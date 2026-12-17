import { createFolderActions, createFolderWork } from '@cache/core';
import { toast } from '../../ui/Toast';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from '../sync/syncInstance';
import { folderSheets } from './folderSheets';

export const folderWork = createFolderWork(getSyncEngine);
export const fail = (e: unknown) => toastSaveFailure(failKind(e));

const actions = createFolderActions({
  work: folderWork,
  getEngine: getSyncEngine,
  toast,
  openDelete: (id, plan) => folderSheets.set({ dialog: { kind: 'delete', id, plan } }),
  fail,
});

export const createFolder = (workspace: string, parent: string | null, name: string) =>
  actions.create(workspace, parent, name);
export const renameFolder = actions.rename;
export const deleteFolder = actions.remove;
export const askDeleteFolder = actions.askDelete;
