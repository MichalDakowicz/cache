import type { ConflictResolution, SyncConflict } from '@cache/core';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from '../sync/syncInstance';
import { toast } from '../../lib/toast';
import { startMerging, stopMerging } from './conflictState';
import { findEditor } from './editorBus';
import { openMergeWindow } from './mergeWindow';
import { clearFlipped } from './picksStore';
import { conflictKey } from './queuePolicy';
import { keptMineToast, keptOtherToast, mergedToast, pickedToast } from './sheetText';
import { defaultExcluded, effectiveExcluded, pickedBody, splitPieces } from './splitPieces';

/** The seconds "Merged both" or "Kept your picks" can be undone, like the delete-forever window. */
const UNDO_SECONDS = 5;

/** A choice being applied; a second click on the same split must not apply it twice. */
const choosing = new Set<string>();

/** From here the open editor builds on the server's version: our text rides on top of it. */
const rebaseEditor = (c: SyncConflict): void =>
  findEditor(c.table, c.id)?.rebase({ updatedAt: c.theirsUpdatedAt, body: c.theirs });

const fail = (e: unknown) => toastSaveFailure(failKind(e));

/** Applies a side's choice and puts the text it returns into an editor open on the item. */
async function apply(c: SyncConflict, choice: 'mine' | 'theirs'): Promise<void> {
  const engine = await getSyncEngine();
  await findEditor(c.table, c.id)?.flush();
  const body = await engine.resolve(c.table, c.id, choice);
  clearFlipped(conflictKey(c));
  rebaseEditor(c);
  const editor = findEditor(c.table, c.id);
  if (body !== null && editor && editor.read() !== body) editor.replace(body);
}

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
  toast: string;
}

/**
 * What the Undo window ended on: the text the item showed, with anything typed meanwhile. The
 * engine decides under its own lock whether typing reached the queue (see `from`), so typing is
 * never overwritten by the shown text nor hidden behind it. The editor already shows the text,
 * so it is not touched: closing the sheet inside the window loses nothing either.
 */
async function applyShown(c: SyncConflict, shown: string, from: string): Promise<void> {
  const key = conflictKey(c);
  try {
    const engine = await getSyncEngine();
    await findEditor(c.table, c.id)?.flush();
    const choice: ConflictResolution = { body: shown, from };
    await engine.resolve(c.table, c.id, choice);
    clearFlipped(key);
    rebaseEditor(c);
  } catch (e) {
    fail(e);
  } finally {
    stopMerging(key);
  }
}

/**
 * The result shows at once; the engine applies it when the Undo window ends. Undo (or a page that
 * leaves inside the window) puts this computer's text back and the split returns with its picks;
 * if more was typed meanwhile, that text is kept instead and the conflict is resolved with it.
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
    const editor = findEditor(c.table, c.id);
    editor?.replace(result);
    // what the editor reads back for the result, which can differ from it in blank lines
    const shown = editor?.read();
    // Undo or a page that leaves: nothing typed meanwhile goes back to this computer's text; typing
    // stays on top of the merge that was shown (the split would list its lines twice)
    const restore = () => {
      const open = findEditor(c.table, c.id);
      if (open && shown !== undefined) {
        const now = open.read();
        if (now !== shown) {
          void applyShown(c, now, mine);
          return;
        }
        open.replace(mine);
      }
      stopMerging(key);
    };
    const window = openMergeWindow(UNDO_SECONDS, {
      apply: () => void applyShown(c, shown ?? result, mine),
      drop: restore,
    });
    toast(plan.toast, {
      seconds: UNDO_SECONDS,
      undo: () => {
        if (window.cancel()) restore();
      },
    });
  } catch (e) {
    stopMerging(key);
    fail(e);
  } finally {
    choosing.delete(key);
  }
}

/** Every change as the split starts: the sides only one device changed, and both sides of a clash. */
export const keepBoth = (c: SyncConflict): Promise<void> =>
  keepWithUndo(c, {
    result: (mine) => {
      const pieces = splitPieces(mine, c.theirs, c.base);
      return pickedBody(pieces, defaultExcluded(pieces));
    },
    toast: mergedToast,
  });

/** The unchanged lines and the sides picked in each change. */
export const keepPicked = (c: SyncConflict, flipped: ReadonlySet<string>): Promise<void> =>
  keepWithUndo(c, {
    result: (mine) => {
      const pieces = splitPieces(mine, c.theirs, c.base);
      return pickedBody(pieces, effectiveExcluded(pieces, flipped));
    },
    toast: pickedToast,
  });
