import {
  contentCount,
  createWorkspaceWork,
  parseWorkspace,
  type ContentTable,
  type DeleteContents,
  type Workspace,
} from '@cache/core';
import { toast } from '../../lib/toast';
import { deleteNeedsAsk, deletedText, EMPTY_DELETED, movedText } from '../../lib/workspaceDelete';
import { liveOf } from '../../lib/workspaceView';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { getSyncEngine } from '../sync/syncInstance';
import { openWorkspaceSheet } from './workspaceSheetStore';
import { rememberWorkspace } from './workspaceMemory';

const work = createWorkspaceWork(getSyncEngine);

const guard = async (run: () => Promise<void>): Promise<void> => {
  try {
    await run();
  } catch (e) {
    toastSaveFailure(failKind(e));
  }
};

/** From the switcher: made and shown. From a Move menu: made, the item goes in, the view stays. */
export const createWorkspace = (
  name: string,
  move?: { table: ContentTable; id: string },
): Promise<void> =>
  guard(async () => {
    const made = await work.create(name.trim());
    if (!move) return rememberWorkspace(made.id);
    await work.move(move.table, move.id, made.id);
    toast(movedText(made.name));
  });

export const renameWorkspace = (id: string, name: string): Promise<void> =>
  guard(() => work.rename(id, name.trim()));

export const moveToWorkspace = (table: ContentTable, id: string, to: Workspace): Promise<void> =>
  guard(async () => {
    await work.move(table, id, to.id);
    toast(movedText(to.name));
  });

/** After the sheet's answer; the empty delete never comes here. */
export const deleteWorkspace = (id: string, contents: DeleteContents, count: number) =>
  guard(async () => {
    const all = (await (await getSyncEngine()).rows('workspaces')).map(parseWorkspace);
    const main = all.find((w) => w.isMain)?.name ?? '';
    await work.remove(id, contents);
    toast(deletedText(contents, count, main));
  });

/** An empty workspace goes at once, with Undo; one with notes or docs opens the sheet. Main never goes. */
export const askDeleteWorkspace = (id: string): Promise<void> =>
  guard(async () => {
    const engine = await getSyncEngine();
    const live = liveOf((await engine.rows('workspaces')).map(parseWorkspace));
    if (live.find((w) => w.id === id)?.isMain !== false) return;
    const rows = [...(await engine.rows('notes')), ...(await engine.rows('docs'))];
    const count = contentCount(id, rows, live);
    if (deleteNeedsAsk(count)) return openWorkspaceSheet({ kind: 'delete', id, count });
    await work.remove(id, 'move');
    toast(EMPTY_DELETED, { undo: () => void guard(() => work.restore(id)) });
  });
