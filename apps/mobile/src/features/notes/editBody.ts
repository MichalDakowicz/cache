import { keepNoteTitle, type ContentTable } from '@cache/core';
import { readRow, updateRow } from '../sync/writes';
import { bridgeFor, docBridgeFor } from './noteNav';
import { saveNoteBody } from './saveNoteBody';

/** Late changes to one note or doc run one after the other, each on what the one before left. */
const chains = new Map<string, Promise<unknown>>();
/** The save of a note or doc that was just closed: a late change reads the row only after it. */
const closing = new Map<string, Promise<unknown>>();

export function holdClosing(id: string, flush: Promise<unknown>): void {
  const held = flush.catch(() => undefined);
  closing.set(id, held);
  void held.then(() => closing.get(id) === held && closing.delete(id));
}

async function changeDoc(id: string, change: (body: string) => string): Promise<void> {
  const row = await readRow('docs', id);
  if (typeof row?.body !== 'string') return;
  const body = change(row.body);
  if (body !== row.body) await updateRow('docs', id, { body }, row.base);
}

async function apply(
  table: ContentTable,
  id: string,
  edit: (body: string) => string,
): Promise<void> {
  await closing.get(id);
  const note = table === 'notes';
  // whether the note has a title never depends on where its images are
  const change = note ? (body: string) => keepNoteTitle(body, edit(body)) : edit;
  // the open editor, read when asked; a closed note is changed the way every save goes, on the row
  // as it is when the change runs and judged against that version
  const live = note ? bridgeFor(id) : docBridgeFor(id);
  if (!live) return note ? saveNoteBody(id, change) : changeDoc(id, change);
  const text = live.read();
  const next = change(text);
  if (next === text) return;
  live.apply(next);
  await live.flush();
}

/**
 * Changes the text of a saved note or doc as it is now, open or not, so nothing typed since is written
 * over. For changes that arrive late: a slow picture, an Undo after the note was closed.
 */
export function editBody(
  id: string,
  change: (body: string) => string,
  table: ContentTable = 'notes',
): Promise<void> {
  const run = (chains.get(id) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => apply(table, id, change));
  chains.set(id, run);
  return run.finally(() => {
    if (chains.get(id) === run) chains.delete(id);
  });
}
