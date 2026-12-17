import { local } from '../sync/localError';
import type { SyncEngine } from '../sync/engineTypes';
import type { ContentTable } from '../sync/types';
import {
  liveWorkspaces,
  mainIdOf,
  nextPosition,
  parseWorkspace,
  type DeleteContents,
  type Workspace,
} from './model';

export interface WorkspaceWork {
  /** The workspaces that are not deleted, Main first. Reads this device's copy. */
  list(): Promise<Workspace[]>;
  /** An empty name is allowed and stays empty; one over 200 characters is refused. */
  create(name?: string): Promise<Workspace>;
  rename(id: string, name: string): Promise<void>;
  /**
   * Deletes a workspace (Main, or one this device does not know, refuses): its notes and docs go
   * to Main or to the trash, the server
   * does that in the same step. Undo with `restore`; what was moved stays in Main.
   */
  remove(id: string, contents: DeleteContents): Promise<void>;
  restore(id: string): Promise<void>;
  /** A deleted target puts the item in Main; one this device does not know is refused. */
  move(table: ContentTable, id: string, workspaceId: string): Promise<void>;
}

/**
 * Workspace writes on this device's copy: durable at once, sent when the network is there, so they
 * work offline. `getEngine` is the app's one engine.
 */
/** The server's check on workspaces.name, which counts characters. */
const MAX_NAME = 200;

function checkName(name: string): void {
  if ([...name].length > MAX_NAME) throw new Error('A workspace name is at most 200 characters');
}

export function createWorkspaceWork(getEngine: () => Promise<SyncEngine>): WorkspaceWork {
  const all = async (e: SyncEngine) => (await e.rows('workspaces')).map(parseWorkspace);
  const live = async (e: SyncEngine) => liveWorkspaces(await e.rows('workspaces'));

  return {
    list: () => local(async () => live(await getEngine())),

    create: async (name = '') => {
      checkName(name);
      return local(async () => {
        const e = await getEngine();
        const row = await e.create('workspaces', { name, position: nextPosition(await live(e)) });
        return parseWorkspace(row);
      });
    },

    rename: async (id, name) => {
      checkName(name);
      return local(async () => (await getEngine()).update('workspaces', id, { name }));
    },

    async remove(id, contents) {
      const e = await local(getEngine);
      const found = (await local(() => all(e))).find((w) => w.id === id);
      if (!found) throw new Error('This workspace is not on this device');
      if (found.isMain) throw new Error('Main cannot be deleted');
      // shown at once; the server stamps its own time when the delete lands
      await local(() =>
        e.update('workspaces', id, {
          deleted_at: new Date().toISOString(),
          deleted_contents: contents,
        }),
      );
    },

    restore: (id) =>
      local(async () =>
        (await getEngine()).update('workspaces', id, { deleted_at: null, deleted_contents: null }),
      ),

    async move(table, id, workspaceId) {
      const e = await local(getEngine);
      const known = await local(() => all(e));
      const found = known.find((w) => w.id === workspaceId);
      if (!found) throw new Error('This workspace is not on this device');
      const target = found.deletedAt === null ? workspaceId : mainIdOf(known);
      const row = await local(() => e.row(table, id));
      // the folder stays in its workspace: leaving the workspace leaves the folder behind
      const left = row?.workspace_id !== target;
      await local(() =>
        e.update(table, id, { workspace_id: target, ...(left && { folder_id: null }) }),
      );
    },
  };
}
