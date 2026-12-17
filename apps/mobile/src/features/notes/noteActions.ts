import {
  afterMove,
  createKeepOutToggle,
  restorePatch,
  stripImageTokens,
  type Note,
  type Tint,
} from '@cache/core';
import { addTagToBody } from '../../lib/addTag';
import { baseOf } from '../../lib/noteRows';
import { createSettleGroup } from '../../lib/settleGroup';
import { onAppState } from '../../native/appState';
import { copyToClipboard } from '../../native/clipboard';
import { toast } from '../../ui/Toast';
import { onForget } from '../sync/forgetHooks';
import { workspaceSnapshot } from '../workspaces/workspaceSnapshot';
import { hideRow, showRow } from '../sync/hiddenRows';
import { removeRow, updateRow } from '../sync/writes';
import { makeDoc } from './makeDoc';
import { run } from './saveToast';
import { saveNoteBody } from './saveNoteBody';

const FOREVER_SECONDS = 5;

const set = (id: string, patch: Record<string, unknown>) => updateRow('notes', id, patch);

/** A move is instant and comes with an Undo toast; each one is a write to this phone's queue. */
function move(
  note: Note,
  to: Record<string, unknown>,
  back: Record<string, unknown>,
  text: string,
): void {
  const moved = set(note.id, to);
  void run(moved);
  toast(text, { undo: () => void run(afterMove(moved, () => set(note.id, back))) });
}

export const pin = (note: Note): void => {
  void run(set(note.id, { pinned: !note.pinned }));
  toast(note.pinned ? 'Unpinned' : 'Pinned');
};

export const tint = (note: Note, to: Tint | null): void => void run(set(note.id, { tint: to }));

export const archive = (note: Note): void =>
  move(note, { archived_at: new Date().toISOString() }, { archived_at: null }, 'Archived');

export const unarchive = (note: Note): void =>
  move(
    note,
    { archived_at: null },
    { archived_at: new Date().toISOString() },
    'Moved back to notes',
  );

export const trash = (note: Note): void =>
  move(
    note,
    { trashed_at: new Date().toISOString() },
    { trashed_at: null },
    'Moved to trash · 30 days to undo',
  );

/** A note trashed from the Archive goes back to the Archive. */
export function restore(note: Note): void {
  // back to its own workspace, or Main when that one is deleted
  const { to, back } = restorePatch(note, workspaceSnapshot().all);
  move(note, to, back, note.archivedAt ? 'Moved back to archive' : 'Moved back to notes');
}

/** The deletes still inside their Undo window. */
const waiting = createSettleGroup();
let watching = false;

// the app going to the background ends the window, as the web's does on pagehide: a kill would
// otherwise bring the note back
const settleOnBackground = (): void => {
  if (watching) return;
  watching = true;
  onAppState((active) => active || waiting.settleAll());
};

// a copy that is gone has nothing left to delete
onForget(() => waiting.dropAll());

/** Out of every list at once; the delete itself waits out the Undo window. */
export function deleteForever(note: Note): void {
  hideRow(note.id);
  settleOnBackground();
  let settled = false;
  const settle = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    leave();
    void run(removeRow('notes', note.id).finally(() => showRow(note.id)));
  };
  const timer = setTimeout(settle, FOREVER_SECONDS * 1000);
  const leave = waiting.add(settle, () => {
    settled = true;
    clearTimeout(timer);
  });
  toast('Deleted for good', {
    seconds: FOREVER_SECONDS,
    undo: () => {
      settled = true;
      clearTimeout(timer);
      leave();
      showRow(note.id);
    },
  });
}

const toggleKeepOut = createKeepOutToggle({ updateRow, toast });

/** Turning it on says so with an Undo; turning it off just says AI can read it again. */
export const keepOut = (note: Note): void =>
  toggleKeepOut('notes', note.id, note.aiExcluded, (work) => void run(work));

export const copy = (note: Note): void => {
  void copyToClipboard(stripImageTokens(note.body)).then((ok) => ok && toast('Note copied'));
};

/** `body`: the note's text when it is open with edits not saved yet. */
export const makeItADoc = (note: Note, body?: string): void => makeDoc(note, body);

export const addTag = (note: Note, tag: string, body: string = note.body): void => {
  const next = addTagToBody(body, tag);
  if (next !== body) void run(saveNoteBody(note.id, next, baseOf(note)));
};
