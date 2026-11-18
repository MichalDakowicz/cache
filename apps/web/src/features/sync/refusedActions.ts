import { createRefusedActions } from '@cache/core';
import { findEditor } from '../conflict/editorBus';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from './syncInstance';

export const { tryAgain, discardRow } = createRefusedActions({
  engine: getSyncEngine,
  findEditor,
  fail: (e) => toastSaveFailure(failKind(e)),
});
