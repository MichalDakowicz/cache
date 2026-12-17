import { local } from '../sync/localError';
import type { SyncEngine } from '../sync/engineTypes';
import type { ContentTable } from '../sync/types';
import { mainIdOf, parseWorkspace, type DeleteContents } from '../workspaces/model';
import { liveFolders, parseFolder, type Folder } from './model';
import { nearestLive } from './settle';
import { withDescendants } from './tree';

/** Where an item goes: a folder (its workspace follows), or the top of a workspace. */
export type Target = { folder: string } | { workspace: string };

export interface FolderWork {
  /** The folders that are not deleted, by name. Reads this device's copy. */
  list(): Promise<Folder[]>;
  /** Under `parent`, or at the top of `workspace`; an empty name is allowed, one over 200 characters is refused. */
  create(workspace: string, parent: string | null, name?: string): Promise<Folder>;
  rename(id: string, name: string): Promise<void>;
  /** A new parent in the same workspace (null: the workspace top); itself or below itself is refused. */
  move(id: string, parent: string | null): Promise<void>;
  /** Contents move one level up or go to the trash; the server does that in the same step. */
  remove(id: string, contents: DeleteContents): Promise<void>;
  restore(id: string): Promise<void>;
  /** A deleted target lands where the server puts it; one this device does not know is refused. */
  moveItem(table: ContentTable, id: string, to: Target): Promise<void>;
}

/** The server's check on folders.name, which counts characters. */
const MAX_NAME = 200;

function checkName(name: string): void {
  if ([...name].length > MAX_NAME) throw new Error('A folder name is at most 200 characters');
}

/**
 * Folder writes on this device's copy: durable at once, sent when the network is there, in the
 * order they were made (a folder always goes before what is put in it).
 */
export function createFolderWork(getEngine: () => Promise<SyncEngine>): FolderWork {
  const all = async (e: SyncEngine) => (await e.rows('folders')).map(parseFolder);
  const need = async (e: SyncEngine, id: string): Promise<Folder> => {
    const found = (await local(() => all(e))).find((f) => f.id === id);
    if (!found) throw new Error('This folder is not on this device');
    return found;
  };

  return {
    list: () => local(async () => liveFolders(await (await getEngine()).rows('folders'))),

    async create(workspace, parent, name = '') {
      checkName(name);
      const e = await local(getEngine);
      if (parent !== null) {
        const up = (await local(() => all(e))).find((f) => f.id === parent);
        if (!up) throw new Error('This folder is not on this device');
        if (up.workspaceId !== workspace || up.deletedAt !== null) {
          throw new Error('A folder goes inside a folder of the same workspace');
        }
      }
      const row = await local(() =>
        e.create('folders', { workspace_id: workspace, parent_id: parent, name }),
      );
      return parseFolder(row);
    },

    rename: async (id, name) => {
      checkName(name);
      return local(async () => (await getEngine()).update('folders', id, { name }));
    },

    async move(id, parent) {
      const e = await local(getEngine);
      const known = await local(() => all(e));
      const own = known.find((f) => f.id === id);
      if (!own) throw new Error('This folder is not on this device');
      if (parent !== null) {
        const up = known.find((f) => f.id === parent);
        if (!up) throw new Error('This folder is not on this device');
        if (up.workspaceId !== own.workspaceId) throw new Error('A folder stays in its workspace');
        if (withDescendants(id, known).has(parent)) {
          throw new Error('A folder cannot go inside itself');
        }
      }
      await local(() => e.update('folders', id, { parent_id: parent }));
    },

    async remove(id, contents) {
      const e = await local(getEngine);
      await need(e, id);
      // shown at once; the server stamps its own time when the delete lands
      await local(() =>
        e.update('folders', id, {
          deleted_at: new Date().toISOString(),
          deleted_contents: contents,
        }),
      );
    },

    restore: (id) =>
      local(async () =>
        (await getEngine()).update('folders', id, { deleted_at: null, deleted_contents: null }),
      ),

    async moveItem(table, id, to) {
      const e = await local(getEngine);
      if ('folder' in to) {
        const folders = await local(() => all(e));
        const own = folders.find((f) => f.id === to.folder);
        if (!own) throw new Error('This folder is not on this device');
        // a deleted folder lands the item where the server puts it: the nearest folder above
        // that is alive, else the top of the workspace
        const there = folders.find((f) => f.id === nearestLive(to.folder, folders));
        await local(() =>
          e.update(table, id, { workspace_id: own.workspaceId, folder_id: there?.id ?? null }),
        );
        return;
      }
      const spaces = await local(async () => (await e.rows('workspaces')).map(parseWorkspace));
      const found = spaces.find((w) => w.id === to.workspace);
      if (!found) throw new Error('This workspace is not on this device');
      const workspace = found.deletedAt === null ? found.id : mainIdOf(spaces);
      await local(() => e.update(table, id, { workspace_id: workspace, folder_id: null }));
    },
  };
}
