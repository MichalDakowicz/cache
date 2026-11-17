import {
  conflictText,
  createConflictChoices,
  createConflictList,
  createMerging,
  createPicks,
  createRefusedActions,
  openMergeWindow,
} from '@cache/core';
import { onAppState } from '../../native/appState';
import { toast } from '../../ui/Toast';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { onForget } from '../sync/forgetHooks';
import { getSyncEngine, isForgotten } from '../sync/syncInstance';
import { findEditor } from './editorRegistry';

/** The conflict words as the phone says them ("This phone", "Keep this phone's"). */
export const phoneText = conflictText('phone');

/** Conflicts whose merge is inside its Undo window, and the sides picked in each open split. */
export const merging = createMerging();
export const picks = createPicks();

const fail = (e: unknown) => toastSaveFailure(failKind(e));

export const { keepSide, keepBoth, keepPicked } = createConflictChoices({
  engine: getSyncEngine,
  findEditor,
  startMerging: merging.start,
  stopMerging: merging.stop,
  clearFlipped: picks.clear,
  toast,
  fail,
  // an app sent away inside the window drops the merge: the conflict is still parked and returns
  openWindow: (seconds, end) =>
    openMergeWindow(seconds, end, (leave) => onAppState((active) => active || leave())),
  text: phoneText,
});

export const { tryAgain, discardRow } = createRefusedActions({
  engine: getSyncEngine,
  findEditor,
  fail,
});

/** The parked conflicts, shared by every card and the open note. */
export const conflictList = createConflictList({
  engine: getSyncEngine,
  gone: isForgotten,
  onCopyChange: onForget,
});
