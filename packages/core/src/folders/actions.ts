import type { SyncEngine } from '../sync/engineTypes';
import type { ContentTable } from '../sync/types';
import { movedText } from '../workspaces/delete';
import { parseWorkspace, type DeleteContents } from '../workspaces/model';
import { EMPTY_DELETED, deletedText } from './delete';
import { parseFolder } from './model';
import { planDelete, type DeletePlan } from './view';
import type { FolderWork, Target } from './work';

export interface FolderActionDeps {
  work: FolderWork;
  getEngine: () => Promise<SyncEngine>;
  toast: (text: string, options?: { undo?: () => void }) => void;
  /** Opens the card that asks what happens to what is in a folder. */
  openDelete: (id: string, plan: DeletePlan) => void;
  /** Tells the person a write failed. */
  fail: (error: unknown) => void;
}

/**
 * What the pill row, the Move lists and a drag do, with the toasts the boards draw. Each action
 * tells `fail` about an error instead of throwing, so a screen can call it and forget it.
 */
export function createFolderActions({
  work,
  getEngine,
  toast,
  openDelete,
  fail,
}: FolderActionDeps) {
  const guard = async (run: () => Promise<void>): Promise<void> => {
    try {
      await run();
    } catch (e) {
      fail(e);
    }
  };

  /** What a folder's contents move up to: its parent folder, else its workspace. */
  const parentName = async (id: string): Promise<string> => {
    const engine = await getEngine();
    const folders = (await engine.rows('folders')).map(parseFolder);
    const own = folders.find((f) => f.id === id);
    const up = folders.find((f) => f.id === own?.parentId);
    if (up) return up.name;
    const spaces = (await engine.rows('workspaces')).map(parseWorkspace);
    return spaces.find((w) => w.id === own?.workspaceId)?.name ?? '';
  };

  return {
    /** Under `parent` (null: the workspace top); with `move`, the item goes in and the view stays. */
    create: (
      workspace: string,
      parent: string | null,
      name: string,
      move?: { table: ContentTable; id: string },
    ): Promise<void> =>
      guard(async () => {
        const made = await work.create(workspace, parent, name.trim());
        if (!move) return;
        await work.moveItem(move.table, move.id, { folder: made.id });
        toast(movedText(made.name));
      }),

    rename: (id: string, name: string): Promise<void> => guard(() => work.rename(id, name.trim())),

    /** `name`: the place's name, for the toast. */
    moveItem: (table: ContentTable, id: string, to: Target, name: string): Promise<void> =>
      guard(async () => {
        await work.moveItem(table, id, to);
        toast(movedText(name));
      }),

    /** After the card's answer; the empty delete never comes here. */
    remove: (id: string, contents: DeleteContents, items: number): Promise<void> =>
      guard(async () => {
        const up = await parentName(id);
        await work.remove(id, contents);
        toast(deletedText(contents, items, up));
      }),

    /** An empty folder goes at once, with Undo; one with anything in it opens the card. */
    askDelete: (id: string): Promise<void> =>
      guard(async () => {
        const engine = await getEngine();
        const folders = (await engine.rows('folders')).map(parseFolder);
        const rows = [...(await engine.rows('notes')), ...(await engine.rows('docs'))];
        const plan = planDelete(id, rows, folders);
        if (plan.ask) return openDelete(id, plan);
        await work.remove(id, 'move');
        toast(EMPTY_DELETED, { undo: () => void guard(() => work.restore(id)) });
      }),
  };
}

export type FolderActions = ReturnType<typeof createFolderActions>;
