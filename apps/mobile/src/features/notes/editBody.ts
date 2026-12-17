import { keepNoteTitle } from '@cache/core';
import { bridgeFor } from './noteNav';
import { saveNoteBody } from './saveNoteBody';

/** Late changes to one note run one after the other, each on what the one before left. */
const chains = new Map<string, Promise<unknown>>();
/** The save of a note that was just closed: a late change reads the note only after it. */
const closing = new Map<string, Promise<unknown>>();

export function holdClosing(id: string, flush: Promise<unknown>): void {
  const held = flush.catch(() => undefined);
  closing.set(id, held);
  void held.then(() => closing.get(id) === held && closing.delete(id));
}

async function apply(id: string, edit: (body: string) => string): Promise<void> {
  await closing.get(id);
  // whether the note has a title never depends on where its images are
  const change = (body: string) => keepNoteTitle(body, edit(body));
  // the open editor, read when asked; a closed note is changed the way every save goes, on the row
  // as it is when the change runs and judged against that version
  const live = bridgeFor(id);
  if (!live) return saveNoteBody(id, change);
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
