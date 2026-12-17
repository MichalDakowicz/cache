import { createFolderActions, createFolderWork } from '@cache/core';
import { toast } from '../../lib/toast';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from '../sync/syncInstance';
import { openWorkspaceSheet } from '../workspaces/workspaceSheetStore';

const actions = createFolderActions({
  work: createFolderWork(getSyncEngine),
  getEngine: getSyncEngine,
  toast,
  openDelete: (id, plan) => openWorkspaceSheet({ kind: 'folder-delete', id, plan }),
  fail: (e) => toastSaveFailure(failKind(e)),
});

export const createFolder = actions.create;
export const renameFolder = actions.rename;
export const moveItemTo = actions.moveItem;
export const deleteFolder = actions.remove;
export const askDeleteFolder = actions.askDelete;
