import { keepNoteTitle } from '@cache/core';
import { findEditor } from '../conflict/editorBus';
import { docSavers } from '../docs/docSavers';
import { readRow, updateRow } from '../sync/writes';
import { noteSavers } from './noteSavers';

/** Late changes to one row run one after the other, each on what the one before left. */
const chains = new Map<string, Promise<unknown>>();

async function apply(
  table: 'notes' | 'docs',
  id: string,
  edit: (body: string) => string,
): Promise<void> {
  // whether a note has a title never depends on where its images are
  const change = table === 'notes' ? (body: string) => keepNoteTitle(body, edit(body)) : edit;
  const savers = table === 'notes' ? noteSavers : docSavers;
  /** The open editor or unsaved text, read when asked: either may appear while a read waits. */
  const live = () => {
    const editor = findEditor(table, id);
    const saver = savers.find(id);
    const text = editor?.read() ?? saver?.peek() ?? null;
    return typeof text === 'string' ? { editor, saver, text } : null;
  };
  let now = live();
  let stored: string | undefined;
  if (!now) {
    const body = (await readRow(table, id))?.body;
    stored = typeof body === 'string' ? body : undefined;
    // opened and typed in while the row was being read: that text is the newer one
    now = live();
    if (!now && typeof stored !== 'string') return;
  }
  if (!now) {
    const next = change(stored!);
    if (next !== stored) await updateRow(table, id, { body: next });
    return;
  }
  const next = change(now.text);
  if (next === now.text) return;
  const { editor, saver } = now;
  // the doc's own edit path keeps its Undo history; the rest is put in as is
  if (editor?.swap) editor.swap(next);
  else editor?.replace(next);
  if (saver) {
    saver.set(next);
    await saver.flush();
  } else if (editor) await editor.flush();
  else await updateRow(table, id, { body: next });
}

/**
 * Changes the body of a saved note or doc as it is now, open or not, so nothing typed since is
 * written over. For changes that arrive late: a slow picture, an Undo after closing.
 */
export function editBody(
  table: 'notes' | 'docs',
  id: string,
  change: (body: string) => string,
): Promise<void> {
  const key = `${table}:${id}`;
  const run = (chains.get(key) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => apply(table, id, change));
  chains.set(key, run);
  return run.finally(() => {
    if (chains.get(key) === run) chains.delete(key);
  });
}
