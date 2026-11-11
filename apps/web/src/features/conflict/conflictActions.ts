import { merge3, type SyncConflict } from '@cache/core';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from '../sync/syncInstance';
import { toast } from '../../lib/toast';
import { startMerging, stopMerging } from './conflictState';
import { findEditor } from './editorBus';
import { openMergeWindow } from './mergeWindow';
import { conflictKey } from './queuePolicy';
import { keptMineToast, keptOtherToast, mergedToast } from './sheetText';

/** The seconds "Merged both" can be undone, like the delete-forever window. */
const UNDO_SECONDS = 5;

/** A choice being applied; a second click on the same sheet must not apply it twice. */
const choosing = new Set<string>();

/** Applies the choice and puts the text it returns into an editor open on the item. */
async function apply(c: SyncConflict, choice: 'mine' | 'theirs' | 'both'): Promise<void> {
  const engine = await getSyncEngine();
  await findEditor(c.table, c.id)?.flush();
  const body = await engine.resolve(c.table, c.id, choice);
  const editor = findEditor(c.table, c.id);
  // the editor builds on the server's version from here: our text rides on top of it
  editor?.rebase({ updatedAt: c.theirsUpdatedAt, body: c.theirs });
  if (body !== null && editor && editor.read() !== body) editor.replace(body);
}

const fail = (e: unknown) => toastSaveFailure(failKind(e));

export async function keepSide(
  c: SyncConflict,
  side: 'mine' | 'theirs',
  other: string | null,
): Promise<void> {
  const key = conflictKey(c);
  if (choosing.has(key)) return;
  choosing.add(key);
  try {
    await apply(c, side);
    toast(side === 'mine' ? keptMineToast : keptOtherToast(other));
  } catch (e) {
    fail(e);
  } finally {
    choosing.delete(key);
  }
}

/**
 * The merged text shows at once; the engine applies it when the Undo window ends. Undo puts this
 * computer's text back (unless more was typed meanwhile, which stays) and the sheet returns.
 */
export async function keepBoth(c: SyncConflict): Promise<void> {
  const key = conflictKey(c);
  if (choosing.has(key)) return;
  choosing.add(key);
  try {
    const engine = await getSyncEngine();
    await findEditor(c.table, c.id)?.flush();
    const row = await engine.row(c.table, c.id);
    const mine = typeof row?.body === 'string' ? row.body : c.mine;
    const merged = merge3(c.base ?? '', mine, c.theirs).text;
    startMerging(key);
    findEditor(c.table, c.id)?.replace(merged);
    const window = openMergeWindow(UNDO_SECONDS, () => {
      apply(c, 'both').then(
        () => stopMerging(key),
        (e: unknown) => {
          stopMerging(key);
          fail(e);
        },
      );
    });
    toast(mergedToast, {
      seconds: UNDO_SECONDS,
      undo: () => {
        if (!window.cancel()) return;
        const editor = findEditor(c.table, c.id);
        if (editor?.read() === merged) editor.replace(mine);
        stopMerging(key);
      },
    });
  } catch (e) {
    stopMerging(key);
    fail(e);
  } finally {
    choosing.delete(key);
  }
}
