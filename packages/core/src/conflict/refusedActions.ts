import type { SyncEngine } from '../sync/engineTypes';
import type { Base } from '../sync/localWrites';
import type { SyncTable } from '../sync/types';

/** What an open note or doc lets Discard do to it. */
export interface DiscardEditor {
  read: () => string;
  replace: (body: string) => void;
  rebase: (base: Base) => void;
  flush: () => Promise<unknown>;
  /** Closes the item, which no longer exists. */
  close: () => void;
}

interface Deps {
  engine: () => Promise<SyncEngine>;
  findEditor: (table: SyncTable, id: string) => DiscardEditor | undefined;
  fail: (error: unknown) => void;
}

/** What Try again and Discard do for an item whose edit the server refused. */
export function createRefusedActions({ engine: open, findEditor, fail }: Deps) {
  /** Makes the refused edits ready again and sends them now. */
  async function tryAgain(): Promise<void> {
    try {
      const engine = await open();
      await engine.retryFailed();
      void engine.syncNow();
    } catch (e) {
      fail(e);
    }
  }

  /**
   * Gives up on the row's edits; it falls back to the server's version. An editor open on it takes
   * that version in, like after a conflict choice: typing not saved yet goes with the rest. A row
   * that was never on the server (a refused create) is gone, so its editor closes.
   */
  async function discardRow(table: SyncTable, id: string): Promise<void> {
    try {
      const engine = await open();
      await findEditor(table, id)?.flush();
      await engine.discard(table, id);
      const row = await engine.row(table, id);
      const editor = findEditor(table, id);
      if (!editor) return;
      if (!row) return editor.close();
      if (typeof row.body !== 'string') return;
      if (row.base) editor.rebase(row.base);
      if (editor.read() !== row.body) editor.replace(row.body);
    } catch (e) {
      fail(e);
    }
  }

  return { tryAgain, discardRow };
}
