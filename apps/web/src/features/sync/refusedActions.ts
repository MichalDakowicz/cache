import type { SyncTable } from '@cache/core';
import { findEditor } from '../conflict/editorBus';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from './syncInstance';

/** Makes the refused edits ready again and sends them now. */
export async function tryAgain(): Promise<void> {
  try {
    const engine = await getSyncEngine();
    await engine.retryFailed();
    void engine.syncNow();
  } catch (e) {
    toastSaveFailure(failKind(e));
  }
}

/**
 * Gives up on the row's edits; it falls back to the server's version. An editor open on it takes
 * that version in, like after a conflict choice: typing not saved yet goes with the rest. A row
 * that was never on the server (a refused create) is gone, so its editor closes.
 */
export async function discardRow(table: SyncTable, id: string): Promise<void> {
  try {
    const engine = await getSyncEngine();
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
    toastSaveFailure(failKind(e));
  }
}
