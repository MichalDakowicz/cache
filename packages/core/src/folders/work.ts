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
    const found = (await all(e)).find((f) => f.id === id);
    if (!found) throw new Error('This folder is not on this device');
    return found;
  };

  return {
    list: () => local(async () => liveFolders(await (await getEngine()).rows('folders'))),

    async create(workspace, parent, name = '') {
      checkName(name);
      return local(async () => {
        const e = await getEngine();
        if (parent !== null) {
          const up = await need(e, parent);
          if (up.workspaceId !== workspace || up.deletedAt !== null) {
            throw new Error('A folder goes inside a folder of the same workspace');
          }
        }
        const row = await e.create('folders', { workspace_id: workspace, parent_id: parent, name });
        return parseFolder(row);
      });
    },

    rename: async (id, name) => {
      checkName(name);
      return local(async () => (await getEngine()).update('folders', id, { name }));
    },

    async move(id, parent) {
      const e = await local(getEngine);
      await local(async () => {
        const own = await need(e, id);
        if (parent !== null) {
          const up = await need(e, parent);
          if (up.workspaceId !== own.workspaceId)
            throw new Error('A folder stays in its workspace');
          if (withDescendants(id, await all(e)).has(parent)) {
            throw new Error('A folder cannot go inside itself');
          }
        }
        await e.update('folders', id, { parent_id: parent });
      });
    },

    async remove(id, contents) {
      const e = await local(getEngine);
      await local(async () => {
        await need(e, id);
        // shown at once; the server stamps its own time when the delete lands
        await e.update('folders', id, {
          deleted_at: new Date().toISOString(),
          deleted_contents: contents,
        });
      });
    },

    restore: (id) =>
      local(async () =>
        (await getEngine()).update('folders', id, { deleted_at: null, deleted_contents: null }),
      ),

    async moveItem(table, id, to) {
      const e = await local(getEngine);
      await local(async () => {
        const spaces = (await e.rows('workspaces')).map(parseWorkspace);
        if ('folder' in to) {
          const folders = await all(e);
          const there = nearestLive(to.folder, folders);
          const folder = folders.find((f) => f.id === there);
          if (!folder) {
            if (!folders.some((f) => f.id === to.folder))
              throw new Error('This folder is not on this device');
            // every folder up the line is deleted: the workspace top, as the server puts it
            const top = folders.find((f) => f.id === to.folder) as Folder;
            return e.update(table, id, { workspace_id: top.workspaceId, folder_id: null });
          }
          return e.update(table, id, { workspace_id: folder.workspaceId, folder_id: folder.id });
        }
        const found = spaces.find((w) => w.id === to.workspace);
        if (!found) throw new Error('This workspace is not on this device');
        const workspace = found.deletedAt === null ? found.id : mainIdOf(spaces);
        await e.update(table, id, { workspace_id: workspace, folder_id: null });
      });
    },
  };
}
