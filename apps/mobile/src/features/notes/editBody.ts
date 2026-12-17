import { readRow, updateRow } from '../sync/writes';
import { bridgeFor } from './noteNav';

/** Late changes to one note run one after the other, each on what the one before left. */
const chains = new Map<string, Promise<unknown>>();
/** The save of a note that was just closed: a late change reads the note only after it. */
const closing = new Map<string, Promise<unknown>>();

export function holdClosing(id: string, flush: Promise<unknown>): void {
  const held = flush.catch(() => undefined);
  closing.set(id, held);
  void held.then(() => closing.get(id) === held && closing.delete(id));
}

async function apply(id: string, change: (body: string) => string): Promise<void> {
  await closing.get(id);
  // the open editor, read when asked: it may open while a read waits
  let live = bridgeFor(id);
  let stored: string | undefined;
  if (!live) {
    const body = (await readRow('notes', id))?.body;
    stored = typeof body === 'string' ? body : undefined;
    live = bridgeFor(id);
    if (!live && stored === undefined) return;
  }
  if (!live) {
    const next = change(stored!);
    if (next !== stored) await updateRow('notes', id, { body: next });
    return;
  }
  const text = live.read();
  const next = change(text);
  if (next === text) return;
  live.apply(next);
  await live.flush();
}

/**
 * Changes the text of a saved note as it is now, open or not, so nothing typed since is written
 * over. For changes that arrive late: a slow picture, an Undo after the note was closed.
 */
export function editBody(id: string, change: (body: string) => string): Promise<void> {
  const run = (chains.get(id) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => apply(id, change));
  chains.set(id, run);
  return run.finally(() => {
    if (chains.get(id) === run) chains.delete(id);
  });
}
