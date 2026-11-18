import type { DiscardEditor, SyncTable } from '@cache/core';

/** What an open note lets a conflict choice or a Discard do to it. */
export type OpenEditor = DiscardEditor;

const open = new Map<string, OpenEditor>();
const keyOf = (table: SyncTable, id: string) => `${table}:${id}`;

export const findEditor = (table: SyncTable, id: string): OpenEditor | undefined =>
  open.get(keyOf(table, id));

/** An open note tells the app it is open on this item; returns what ends it. */
export function registerEditor(id: string, editor: OpenEditor): () => void {
  const key = keyOf('notes', id);
  open.set(key, editor);
  return () => {
    if (open.get(key) === editor) open.delete(key);
  };
}
