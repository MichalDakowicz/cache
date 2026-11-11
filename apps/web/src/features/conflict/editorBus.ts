import { useEffect, useRef } from 'react';
import type { SyncTable } from '@cache/core';
import type { Base } from '../sync/writes';

/** What an open note sheet or doc editor lets the conflict sheet do to it. */
export interface OpenEditor {
  /** The whole text as written now. */
  read: () => string;
  /** Puts the text in; the caret stays on its line (at its end). Not a change by the person. */
  replace: (body: string) => void;
  /** From here the editor's saves are judged against this server version. */
  rebase: (base: Base) => void;
  /** Saves what has been typed and not saved yet. */
  flush: () => Promise<unknown>;
}

const open = new Map<string, OpenEditor>();
const keyOf = (table: SyncTable, id: string) => `${table}:${id}`;

export const findEditor = (table: SyncTable, id: string): OpenEditor | undefined =>
  open.get(keyOf(table, id));

/** An editor tells the page it is open on this item, for as long as it is mounted. */
export function useRegisterEditor(table: SyncTable, id: string | null, editor: OpenEditor): void {
  const latest = useRef(editor);
  latest.current = editor;
  useEffect(() => {
    if (!id) return;
    const key = keyOf(table, id);
    const handle: OpenEditor = {
      read: () => latest.current.read(),
      replace: (body) => latest.current.replace(body),
      rebase: (base) => latest.current.rebase(base),
      flush: () => latest.current.flush(),
    };
    open.set(key, handle);
    return () => {
      if (open.get(key) === handle) open.delete(key);
    };
  }, [table, id]);
}
