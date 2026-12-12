import type { SyncEngine } from '../sync/engineTypes';
import type { ContentTable } from '../sync/types';
import { deleteNeedsAsk, deletedText, EMPTY_DELETED, movedText } from './delete';
import { contentCount, parseWorkspace, type DeleteContents, type Workspace } from './model';
import { liveOf } from './view';
import type { WorkspaceWork } from './work';

export interface WorkspaceActionDeps {
  work: WorkspaceWork;
  getEngine: () => Promise<SyncEngine>;
  toast: (text: string, options?: { undo?: () => void }) => void;
  /** Shows a workspace (the switcher's choice is remembered). */
  remember: (id: string) => void;
  /** Opens the card that asks what happens to the notes and docs of a workspace. */
  openDelete: (id: string, count: number) => void;
  /** Tells the person a write failed. */
  fail: (error: unknown) => void;
}

/**
 * What the switcher and the Move lists do, with the toasts the boards draw. Each action tells
 * `fail` about an error instead of throwing, so a screen can call it and forget it.
 */
export function createWorkspaceActions({
  work,
  getEngine,
  toast,
  remember,
  openDelete,
  fail,
}: WorkspaceActionDeps) {
  const guard = async (run: () => Promise<void>): Promise<void> => {
    try {
      await run();
    } catch (e) {
      fail(e);
    }
  };
  const allOf = async (): Promise<Workspace[]> =>
    (await (await getEngine()).rows('workspaces')).map(parseWorkspace);

  return {
    /** From the switcher: made and shown. From a Move list: made, the item goes in, the view stays. */
    create: (name: string, move?: { table: ContentTable; id: string }): Promise<void> =>
      guard(async () => {
        const made = await work.create(name.trim());
        if (!move) return remember(made.id);
        await work.move(move.table, move.id, made.id);
        toast(movedText(made.name));
      }),

    rename: (id: string, name: string): Promise<void> => guard(() => work.rename(id, name.trim())),

    move: (table: ContentTable, id: string, to: Workspace): Promise<void> =>
      guard(async () => {
        await work.move(table, id, to.id);
        toast(movedText(to.name));
      }),

    /** After the card's answer; the empty delete never comes here. */
    remove: (id: string, contents: DeleteContents, count: number): Promise<void> =>
      guard(async () => {
        const main = (await allOf()).find((w) => w.isMain)?.name ?? '';
        await work.remove(id, contents);
        toast(deletedText(contents, count, main));
      }),

    /** An empty workspace goes at once, with Undo; one with notes or docs opens the card. Main never goes. */
    askDelete: (id: string): Promise<void> =>
      guard(async () => {
        const engine = await getEngine();
        const live = liveOf((await engine.rows('workspaces')).map(parseWorkspace));
        if (live.find((w) => w.id === id)?.isMain !== false) return;
        const rows = [...(await engine.rows('notes')), ...(await engine.rows('docs'))];
        const count = contentCount(id, rows, live);
        if (deleteNeedsAsk(count)) return openDelete(id, count);
        await work.remove(id, 'move');
        toast(EMPTY_DELETED, { undo: () => void guard(() => work.restore(id)) });
      }),
  };
}

export type WorkspaceActions = ReturnType<typeof createWorkspaceActions>;
