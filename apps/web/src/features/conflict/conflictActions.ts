import { createConflictChoices } from '@cache/core';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from '../sync/syncInstance';
import { toast } from '../../lib/toast';
import { startMerging, stopMerging } from './conflictState';
import { findEditor } from './editorBus';
import { openMergeWindow } from './mergeWindow';
import { clearFlipped } from './picksStore';
import { keptMineToast, keptOtherToast } from './sheetText';

export const { keepSide, keepBoth, keepPicked } = createConflictChoices({
  engine: getSyncEngine,
  findEditor,
  startMerging,
  stopMerging,
  clearFlipped,
  toast,
  fail: (e) => toastSaveFailure(failKind(e)),
  openWindow: (seconds, end) => openMergeWindow(seconds, end),
  text: { keptMineToast, keptOtherToast },
});
