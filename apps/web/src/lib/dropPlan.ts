import {
  folderOf,
  workspaceOf,
  type Folder,
  type InFolder,
  type Target,
  type Workspace,
} from '@cache/core';

export type DropTarget = { kind: 'folder' | 'workspace'; id: string };

/** What a `data-drop` attribute says: "folder:ID" or "workspace:ID". */
export function parseDrop(value: string | undefined): DropTarget | null {
  const at = value?.indexOf(':') ?? -1;
  if (!value || at < 0) return null;
  const kind = value.slice(0, at);
  const id = value.slice(at + 1);
  return (kind === 'folder' || kind === 'workspace') && id !== '' ? { kind, id } : null;
}

/** The drop target as a move, with the name the toast gives; null when it changes nothing or is not there. */
export function dropPlan(
  item: InFolder,
  drop: DropTarget,
  workspaces: Workspace[],
  folders: Folder[],
): { to: Target; name: string } | null {
  if (drop.kind === 'folder') {
    const target = folders.find((f) => f.id === drop.id && f.deletedAt === null);
    if (!target || folderOf(item, folders) === target.id) return null;
    return { to: { folder: target.id }, name: target.name };
  }
  const target = workspaces.find((w) => w.id === drop.id && w.deletedAt === null);
  if (!target) return null;
  const here = workspaceOf({ workspace_id: item.workspaceId }, workspaces);
  if (here === target.id && folderOf(item, folders) === null) return null;
  return { to: { workspace: target.id }, name: target.name };
}
