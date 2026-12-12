import type { ServerRow } from '../sync/types';

/** What happens to the notes and docs of a workspace that is deleted. */
export type DeleteContents = 'move' | 'trash';

/** One workspace's notes and docs, or every workspace's (null). */
export type WorkspaceScope = string | null;

export interface Workspace {
  id: string;
  /** May be empty: an empty name stays empty. */
  name: string;
  /** Exactly one, made by the server: it can be renamed, never deleted. */
  isMain: boolean;
  position: number;
  deletedAt: string | null;
  deletedContents: DeleteContents | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceChange {
  type: 'insert' | 'update' | 'delete';
  id: string;
}

/** The part of a note or doc row that places it. */
type Placed = Record<string, unknown>;
/** A row of any shape that may say which workspace it is in (a search row, a view row). */
type Placeable = { workspace_id?: unknown } | Placed;

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const orNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);

export function parseWorkspace(r: ServerRow): Workspace {
  return {
    id: r.id,
    name: text(r.name),
    isMain: r.is_main === true,
    position: typeof r.position === 'number' ? r.position : 0,
    deletedAt: orNull(r.deleted_at),
    deletedContents:
      r.deleted_contents === 'trash' || r.deleted_contents === 'move' ? r.deleted_contents : null,
    createdAt: text(r.created_at),
    updatedAt: r.updated_at,
  };
}

/** The workspaces that are not deleted: Main first, then by position, then oldest first. */
export function liveWorkspaces(rows: ServerRow[]): Workspace[] {
  return rows
    .map(parseWorkspace)
    .filter((w) => w.deletedAt === null)
    .sort(
      (a, b) =>
        Number(b.isMain) - Number(a.isMain) ||
        a.position - b.position ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    );
}

/** Null until the first pull has brought the workspaces down. */
export const mainIdOf = (workspaces: Workspace[]): string | null =>
  workspaces.find((w) => w.isMain)?.id ?? null;

/**
 * The workspace a note or doc is in. A row without one (saved on this device before workspaces
 * existed), or in a workspace known to be deleted, is in Main, as the server puts it; null while
 * Main is not known yet. Workspaces are never removed, so an id this device does not know yet (the
 * row came before its workspace) stays that id: the row shows in no workspace until it arrives.
 */
export function workspaceOf(row: Placeable, workspaces: Workspace[]): string | null {
  const id = row.workspace_id;
  if (typeof id !== 'string') return mainIdOf(workspaces);
  const known = workspaces.find((w) => w.id === id);
  return known && known.deletedAt !== null ? mainIdOf(workspaces) : id;
}

/** Whether the row belongs to the scope: everything for null, else the rows of that workspace. */
export function inScope(row: Placeable, scope: WorkspaceScope, workspaces: Workspace[]): boolean {
  return scope === null || workspaceOf(row, workspaces) === scope;
}

/** The test a local search runs on each row: everything for a null scope. */
export const scopeFilter =
  (scope: WorkspaceScope, workspaces: Workspace[]) =>
  (row: Placeable): boolean =>
    inScope(row, scope, workspaces);

/**
 * The row as the server will hold it once a workspace delete that is queued, or just landed, has
 * run: contents of a deleted workspace are in Main ('move') or in the trash ('trash', still named
 * after their workspace so the shared Trash can say where they came from).
 */
export function settleRow<T extends Placed>(row: T, all: Workspace[]): T {
  const gone = all.find((w) => w.id === row.workspace_id && w.deletedAt !== null);
  if (!gone) return row;
  if (gone.deletedContents === 'trash') {
    return row.trashed_at == null ? { ...row, trashed_at: gone.deletedAt } : row;
  }
  // a move leaves the trash alone, as the server does
  if (row.trashed_at != null) return row;
  const main = mainIdOf(all.filter((w) => w.deletedAt === null));
  return main === null ? row : { ...row, workspace_id: main };
}

/**
 * The workspace_id to send along when a row leaves the trash: Main when its own workspace is
 * deleted. Null means nothing to add (the workspace is alive, not known here yet, or Main is not
 * known yet); the server puts a restore into a deleted workspace in Main either way.
 */
export function restoreTarget(row: Placed, all: Workspace[]): string | null {
  const own = all.find((w) => w.id === row.workspace_id);
  return own && own.deletedAt !== null ? mainIdOf(all) : null;
}

/** How many notes and docs of the workspace are not in the trash: what deleting it would touch. */
export function contentCount(id: string, rows: Placed[], workspaces: Workspace[]): number {
  return rows.filter((r) => r.trashed_at == null && workspaceOf(r, workspaces) === id).length;
}

export const nextPosition = (workspaces: Workspace[]): number =>
  workspaces.reduce((top, w) => Math.max(top, w.position), 0) + 1;
