import {
  contentCount,
  createWorkspaceActions,
  createWorkspaceWork,
  liveOf,
  parseWorkspace,
  workspaceOf,
  type ContentTable,
  type DeleteContents,
  type Doc,
  type Note,
  type Workspace,
} from '@cache/core';
import { decideDelete } from '../../lib/deleteCheck';
import { moveWithUndo, type MoveDeps } from '../../lib/workspaceMove';
import { toast } from '../../ui/Toast';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from '../sync/syncInstance';
import { readRow } from '../sync/writes';
import { memory } from './workspaceMemory';
import { workspaceSheets } from './workspaceSheets';
import { workspaceSnapshot } from './workspaceSnapshot';

const work = createWorkspaceWork(getSyncEngine);
const fail = (e: unknown) => toastSaveFailure(failKind(e));
const deps: MoveDeps = {
  work,
  toast,
  fail,
  placeNow: async (table, id) => {
    const row = await readRow(table, id);
    return row ? workspaceOf(row, workspaceSnapshot().all) : null;
  },
};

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
export const askDeleteWorkspace = actions.askDelete;

/** Notes and docs in the workspace now, read from this phone's copy. */
async function countNow(id: string): Promise<number> {
  const engine = await getSyncEngine();
  const live = liveOf((await engine.rows('workspaces')).map(parseWorkspace));
  const rows = [...(await engine.rows('notes')), ...(await engine.rows('docs'))];
  return contentCount(id, rows, live);
}

/**
 * The card's answer. The contents are counted again first: if the number changed the card is shown
 * again with the new one, and a workspace that emptied meanwhile goes at once with Undo.
 */
export async function confirmDeleteWorkspace(
  id: string,
  contents: DeleteContents,
  shown: number,
): Promise<void> {
  try {
    const now = await countNow(id);
    const next = decideDelete(shown, now);
    if (next === 'quick') return await actions.askDelete(id);
    if (next === 'ask') return workspaceSheets.set({ dialog: { kind: 'delete', id, count: now } });
    await actions.remove(id, contents, now);
  } catch (e) {
    fail(e);
  }
}

type Movable = Pick<Note | Doc, 'id' | 'workspaceId'>;

const placeOf = (item: Movable): string | null =>
  workspaceOf({ workspace_id: item.workspaceId }, workspaceSnapshot().all);

/** The phone's Move says so with an Undo (board 38), which the shared action does not. */
export const moveItem = (table: ContentTable, item: Movable, to: Workspace): Promise<void> =>
  moveWithUndo(deps, table, item.id, to, placeOf(item));

export const moveNote = (note: Note, to: Workspace): Promise<void> => moveItem('notes', note, to);

/** "New workspace…" in a Move list: made, the item goes in, the view stays. */
export async function createAndMove(
  name: string,
  table: ContentTable,
  item: Movable,
): Promise<void> {
  try {
    const made = await work.create(name.trim());
    await moveItem(table, item, made);
  } catch (e) {
    fail(e);
  }
}
