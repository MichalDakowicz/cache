import {
  createWorkspaceActions,
  createWorkspaceWork,
  workspaceOf,
  type Note,
  type Workspace,
} from '@cache/core';
import { moveWithUndo, type MoveDeps } from '../../lib/workspaceMove';
import { toast } from '../../ui/Toast';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from '../sync/syncInstance';
import { memory } from './workspaceMemory';
import { workspaceSheets } from './workspaceSheets';
import { workspaceSnapshot } from './workspaceSnapshot';

const work = createWorkspaceWork(getSyncEngine);
const fail = (e: unknown) => toastSaveFailure(failKind(e));
const deps: MoveDeps = { work, toast, fail };

const actions = createWorkspaceActions({
  work,
  getEngine: getSyncEngine,
  toast,
  remember: memory.remember,
  openDelete: (id, count) => workspaceSheets.set({ dialog: { kind: 'delete', id, count } }),
  fail,
});

export const createWorkspace = (name: string) => actions.create(name);
export const renameWorkspace = actions.rename;
export const deleteWorkspace = actions.remove;
export const askDeleteWorkspace = actions.askDelete;

const placeOf = (note: Note): string | null =>
  workspaceOf({ workspace_id: note.workspaceId }, workspaceSnapshot().all);

/** The phone's Move says so with an Undo (board 38), which the shared action does not. */
export const moveNote = (note: Note, to: Workspace): Promise<void> =>
  moveWithUndo(deps, 'notes', note.id, to, placeOf(note));

/** "New workspace…" in a Move list: made, the note goes in, the view stays. */
export async function createAndMove(name: string, note: Note): Promise<void> {
  try {
    const made = await work.create(name.trim());
    await moveNote(note, made);
  } catch (e) {
    fail(e);
  }
}
