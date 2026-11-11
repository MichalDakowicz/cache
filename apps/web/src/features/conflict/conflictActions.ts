import type { ConflictResolution, SyncConflict } from '@cache/core';
import { merge3 } from '@cache/core';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from '../sync/syncInstance';
import { toast } from '../../lib/toast';
import { startMerging, stopMerging } from './conflictState';
import { findEditor } from './editorBus';
import { openMergeWindow } from './mergeWindow';
import { clearExcluded } from './picksStore';
import { conflictKey } from './queuePolicy';
import { keptMineToast, keptOtherToast, mergedToast, pickedToast } from './sheetText';
import { pickedBody, splitPieces } from './splitPieces';

/** The seconds "Merged both" or "Kept your picks" can be undone, like the delete-forever window. */
const UNDO_SECONDS = 5;

/** A choice being applied; a second click on the same split must not apply it twice. */
const choosing = new Set<string>();

/** Applies the choice and puts the text it returns into an editor open on the item. */
async function apply(c: SyncConflict, choice: ConflictResolution): Promise<void> {
  const engine = await getSyncEngine();
  await findEditor(c.table, c.id)?.flush();
  const body = await engine.resolve(c.table, c.id, choice);
  clearExcluded(conflictKey(c));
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

interface Plan {
  /** The text the item shows during the Undo window, from this computer's text now. */
  result: (mine: string) => string;
  /** What is applied when the window ends, given the text the item shows by then. */
  choice: (shown: string) => ConflictResolution;
  toast: string;
}

/**
 * The result shows at once; the engine applies it when the Undo window ends. Undo puts this
 * computer's text back (unless more was typed meanwhile, which stays) and the split returns.
 */
async function keepWithUndo(c: SyncConflict, plan: Plan): Promise<void> {
  const key = conflictKey(c);
  if (choosing.has(key)) return;
  choosing.add(key);
  try {
    const engine = await getSyncEngine();
    await findEditor(c.table, c.id)?.flush();
    const row = await engine.row(c.table, c.id);
    const mine = typeof row?.body === 'string' ? row.body : c.mine;
    const result = plan.result(mine);
    startMerging(key);
    findEditor(c.table, c.id)?.replace(result);
    const window = openMergeWindow(UNDO_SECONDS, () => {
      const shown = findEditor(c.table, c.id)?.read() ?? result;
      apply(c, plan.choice(shown)).then(
        () => stopMerging(key),
        (e: unknown) => {
          stopMerging(key);
          fail(e);
        },
      );
    });
    toast(plan.toast, {
      seconds: UNDO_SECONDS,
      undo: () => {
        if (!window.cancel()) return;
        const editor = findEditor(c.table, c.id);
        if (editor?.read() === result) editor.replace(mine);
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

/** Every change from both sides: the line merge (the engine merges again with later typing). */
export const keepBoth = (c: SyncConflict): Promise<void> =>
  keepWithUndo(c, {
    result: (mine) => merge3(c.base ?? '', mine, c.theirs).text,
    choice: () => 'both',
    toast: mergedToast,
  });

/** The unchanged lines and the sides picked in each change. */
export const keepPicked = (c: SyncConflict, excluded: ReadonlySet<string>): Promise<void> =>
  keepWithUndo(c, {
    result: (mine) => pickedBody(splitPieces(mine, c.theirs), excluded),
    choice: (shown) => ({ body: shown }),
    toast: pickedToast,
  });
