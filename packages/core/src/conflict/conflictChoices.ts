import type { SyncEngine } from '../sync/engineTypes';
import type { Base } from '../sync/localWrites';
import type { ConflictResolution, SyncConflict, SyncTable } from '../sync/types';
import type { MergeWindow, MergeWindowEnd } from './mergeWindow';
import { conflictKey } from './queuePolicy';
import { mergedToast, pickedToast, type ConflictText } from './sheetText';
import { defaultExcluded, effectiveExcluded, pickedBody, splitPieces } from './splitPieces';

/** The seconds "Merged both" or "Kept your picks" can be undone, like the delete-forever window. */
export const UNDO_SECONDS = 5;

/** What an open note or doc lets the conflict choices do to it. */
export interface ConflictEditor {
  /** The whole text as written now. */
  read: () => string;
  /** Puts the text in. Not a change by the person: nothing is queued for saving. */
  replace: (body: string) => void;
  /** From here the editor's saves are judged against this server version. */
  rebase: (base: Base) => void;
  /** Saves what has been typed and not saved yet. */
  flush: () => Promise<unknown>;
}

export interface ConflictChoiceDeps {
  engine: () => Promise<SyncEngine>;
  findEditor: (table: SyncTable, id: string) => ConflictEditor | undefined;
  startMerging: (key: string) => void;
  stopMerging: (key: string) => void;
  clearFlipped: (key: string) => void;
  toast: (text: string, options?: { seconds?: number; undo?: () => void }) => void;
  /** Tells the person a choice could not be saved. */
  fail: (error: unknown) => void;
  openWindow: (seconds: number, end: MergeWindowEnd) => MergeWindow;
  text: Pick<ConflictText, 'keptMineToast' | 'keptOtherToast'>;
}

interface Plan {
  /** The text the item shows during the Undo window, from this device's text now. */
  result: (mine: string) => string;
  toast: string;
}

/**
 * The three ways out of a conflict, for whichever app shows it: keep one side, keep every change as
 * the split starts ("Keep both changes"), or keep the picks. The two merges show their result at
 * once and apply it when the Undo window ends.
 */
export function createConflictChoices(deps: ConflictChoiceDeps) {
  const { findEditor, startMerging, stopMerging, clearFlipped, toast, fail, text } = deps;
  /** A choice being applied; a second tap on the same split must not apply it twice. */
  const choosing = new Set<string>();

  /** From here the open editor builds on the server's version: our text rides on top of it. */
  const rebaseEditor = (c: SyncConflict): void =>
    findEditor(c.table, c.id)?.rebase({ updatedAt: c.theirsUpdatedAt, body: c.theirs });

  /** Applies a side's choice and puts the text it returns into an editor open on the item. */
  async function apply(c: SyncConflict, choice: 'mine' | 'theirs'): Promise<void> {
    const engine = await deps.engine();
    await findEditor(c.table, c.id)?.flush();
    const body = await engine.resolve(c.table, c.id, choice);
    clearFlipped(conflictKey(c));
    rebaseEditor(c);
    const editor = findEditor(c.table, c.id);
    if (body !== null && editor && editor.read() !== body) editor.replace(body);
  }

  async function keepSide(
    c: SyncConflict,
    side: 'mine' | 'theirs',
    other: string | null,
  ): Promise<void> {
    const key = conflictKey(c);
    if (choosing.has(key)) return;
    choosing.add(key);
    try {
      await apply(c, side);
      toast(side === 'mine' ? text.keptMineToast : text.keptOtherToast(other));
    } catch (e) {
      fail(e);
    } finally {
      choosing.delete(key);
    }
  }

  /**
   * What the Undo window ended on: the text the item showed, with anything typed meanwhile. The
   * engine decides under its own lock whether typing reached the queue (see `from`), so typing is
   * never overwritten by the shown text nor hidden behind it. The editor already shows the text,
   * so it is not touched: leaving the note inside the window loses nothing either.
   */
  async function applyShown(c: SyncConflict, shown: string, from: string): Promise<void> {
    const key = conflictKey(c);
    try {
      const engine = await deps.engine();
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
   * The result shows at once; the engine applies it when the Undo window ends. Undo (or the app
   * leaving inside the window) puts this device's text back and the split returns with its
   * picks; if more was typed meanwhile, that text is kept instead and the conflict is resolved
   * with it.
   */
  async function keepWithUndo(c: SyncConflict, plan: Plan): Promise<void> {
    const key = conflictKey(c);
    if (choosing.has(key)) return;
    choosing.add(key);
    try {
      const engine = await deps.engine();
      await findEditor(c.table, c.id)?.flush();
      const row = await engine.row(c.table, c.id);
      const mine = typeof row?.body === 'string' ? row.body : c.mine;
      const result = plan.result(mine);
      startMerging(key);
      const editor = findEditor(c.table, c.id);
      editor?.replace(result);
      // what the editor reads back for the result, which can differ from it in blank lines
      const shown = editor?.read();
      // nothing typed meanwhile goes back to this device's text; typing stays on top of the merge
      // that was shown (the split would list its lines twice)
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
      const window = deps.openWindow(UNDO_SECONDS, {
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
  const keepBoth = (c: SyncConflict): Promise<void> =>
    keepWithUndo(c, {
      result: (mine) => {
        const pieces = splitPieces(mine, c.theirs, c.base);
        return pickedBody(pieces, defaultExcluded(pieces));
      },
      toast: mergedToast,
    });

  /** The unchanged lines and the sides picked in each change. */
  const keepPicked = (c: SyncConflict, flipped: ReadonlySet<string>): Promise<void> =>
    keepWithUndo(c, {
      result: (mine) => {
        const pieces = splitPieces(mine, c.theirs, c.base);
        return pickedBody(pieces, effectiveExcluded(pieces, flipped));
      },
      toast: pickedToast,
    });

  return { keepSide, keepBoth, keepPicked };
}
