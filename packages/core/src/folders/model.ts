import type { ServerRow } from '../sync/types';
import type { DeleteContents } from '../workspaces/model';

export interface Folder {
  id: string;
  workspaceId: string;
  /** Null: the folder is at the top of its workspace. */
  parentId: string | null;
  /** May be empty: an empty name stays empty. */
  name: string;
  deletedAt: string | null;
  deletedContents: DeleteContents | null;
  createdAt: string;
  updatedAt: string;
}

export interface FolderChange {
  type: 'insert' | 'update' | 'delete';
  id: string;
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const orNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);

export function parseFolder(r: ServerRow): Folder {
  return {
    id: r.id,
    workspaceId: text(r.workspace_id),
    parentId: orNull(r.parent_id),
    name: text(r.name),
    deletedAt: orNull(r.deleted_at),
    deletedContents:
      r.deleted_contents === 'trash' || r.deleted_contents === 'move' ? r.deleted_contents : null,
    createdAt: text(r.created_at),
    updatedAt: r.updated_at,
  };
}

/** Folders sort by name, whatever the case; ties by age. */
export const byName = (a: Folder, b: Folder): number =>
  a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) ||
  a.createdAt.localeCompare(b.createdAt) ||
  a.id.localeCompare(b.id);

/** The folders that are not deleted, by name. */
export const liveFolders = (rows: ServerRow[]): Folder[] =>
  rows
    .map(parseFolder)
    .filter((f) => f.deletedAt === null)
    .sort(byName);
