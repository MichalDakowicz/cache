import { createWorkspaceActions, createWorkspaceWork } from '@cache/core';
import { toast } from '../../lib/toast';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from '../sync/syncInstance';
import { openWorkspaceSheet } from './workspaceSheetStore';
import { rememberWorkspace } from './workspaceMemory';

const actions = createWorkspaceActions({
  work: createWorkspaceWork(getSyncEngine),
  getEngine: getSyncEngine,
  toast,
  remember: rememberWorkspace,
  openDelete: (id, count) => openWorkspaceSheet({ kind: 'delete', id, count }),
  fail: (e) => toastSaveFailure(failKind(e)),
});

export const createWorkspace = actions.create;
export const renameWorkspace = actions.rename;
export const moveToWorkspace = actions.move;
export const deleteWorkspace = actions.remove;
export const askDeleteWorkspace = actions.askDelete;
