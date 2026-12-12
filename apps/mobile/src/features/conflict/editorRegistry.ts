import type { ContentTable, DiscardEditor, SyncTable } from '@cache/core';

/** What an open note or doc lets a conflict choice or a Discard do to it. */
export type OpenEditor = DiscardEditor;

const open = new Map<string, OpenEditor>();
const keyOf = (table: SyncTable, id: string) => `${table}:${id}`;

export const findEditor = (table: SyncTable, id: string): OpenEditor | undefined =>
  open.get(keyOf(table, id));

/** An open note or doc tells the app it is open on this item; returns what ends it. */
export function registerEditor(table: ContentTable, id: string, editor: OpenEditor): () => void {
  const key = keyOf(table, id);
  open.set(key, editor);
  return () => {
    if (open.get(key) === editor) open.delete(key);
  };
}
