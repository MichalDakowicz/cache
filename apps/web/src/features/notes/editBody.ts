import { findEditor } from '../conflict/editorBus';
import { docSavers } from '../docs/docSavers';
import { readRow, updateRow } from '../sync/writes';
import { noteSavers } from './noteSavers';

/**
 * Changes the body of a saved note or doc as it is now, open or not, so nothing typed since is
 * written over. For changes that arrive late: a slow picture, an Undo after closing.
 */
export async function editBody(
  table: 'notes' | 'docs',
  id: string,
  change: (body: string) => string,
): Promise<void> {
  const editor = findEditor(table, id);
  const saver = (table === 'notes' ? noteSavers : docSavers).find(id);
  const now = editor?.read() ?? saver?.peek() ?? (await readRow(table, id))?.body;
  if (typeof now !== 'string') return;
  const next = change(now);
  if (next === now) return;
  editor?.replace(next);
  if (saver && (editor || saver.peek() !== null)) {
    saver.set(next);
    await saver.flush();
  } else await updateRow(table, id, { body: next });
}
