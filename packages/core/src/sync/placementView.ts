import { changeRows } from './folderCascade';
import type { ServerRow } from './types';

type Places = ReadonlyMap<string, ServerRow>;

const get = (rows: Places, id: unknown): ServerRow | undefined =>
  typeof id === 'string' ? rows.get(id) : undefined;

function liveParent(folders: Places, id: unknown): unknown {
  for (let steps = 0; id != null && steps <= folders.size; steps++) {
    const folder = get(folders, id);
    if (!folder || folder.deleted_at == null) return id;
    id = folder.parent_id;
  }
  return null;
}

/** Where a pending folder write lands under the server's parent and workspace rules. */
export function placeFolder(
  next: ServerRow,
  before: ServerRow | undefined,
  folders: Places,
  spaces: Places,
  main: string | undefined,
  at: string,
): ServerRow {
  let { workspace_id, parent_id, deleted_at, deleted_contents } = next;
  const restoring = before?.deleted_at != null && deleted_at == null;
  if (!before) workspace_id = get(folders, parent_id)?.workspace_id ?? workspace_id ?? main;
  const space = get(spaces, workspace_id);
  if (space?.deleted_at != null && (!before || restoring)) {
    if (restoring || space.deleted_contents === 'trash') {
      deleted_at = restoring ? space.deleted_at : at;
      deleted_contents = 'trash';
    } else if (main !== undefined) {
      workspace_id = main;
      if (get(folders, parent_id)?.workspace_id !== main) parent_id = null;
    }
  }
  if (deleted_at == null && (!before || restoring || parent_id !== before.parent_id)) {
    parent_id = liveParent(folders, parent_id);
  }
  return { ...next, workspace_id, parent_id, deleted_at, deleted_contents };
}

/** Undo revives the workspace's folders if it trashed them. The items keep their new placement. */
export function cascadeWorkspace<T extends ServerRow>(
  folders: Map<string, T>,
  items: Map<string, T> | undefined,
  before: ServerRow,
  next: ServerRow,
  main: string | undefined,
): void {
  const inside = (r: T) => r.workspace_id === next.id;
  if (before.deleted_at == null && next.deleted_at != null) {
    if (next.deleted_contents === 'trash') {
      changeRows(folders, (r) => inside(r) && r.deleted_at == null, {
        deleted_at: next.deleted_at,
        deleted_contents: 'trash',
      });
      if (items)
        changeRows(items, (r) => inside(r) && r.trashed_at == null, {
          trashed_at: next.deleted_at,
        });
    } else if (main !== undefined) {
      changeRows(folders, inside, { workspace_id: main });
      if (items)
        changeRows(items, (r) => inside(r) && r.trashed_at == null, { workspace_id: main });
    }
  } else if (
    before.deleted_at != null &&
    next.deleted_at == null &&
    before.deleted_contents === 'trash'
  ) {
    changeRows(
      folders,
      (r) => inside(r) && r.deleted_at === before.deleted_at && r.deleted_contents === 'trash',
      { deleted_at: null, deleted_contents: null },
    );
  }
}

/** The placement trigger runs when an item changes location or leaves Trash. */
export function placeItem(
  next: ServerRow,
  before: ServerRow | undefined,
  folders: Places,
  spaces: Places,
  main: string | undefined,
  at: string,
): ServerRow {
  const restoring = before?.trashed_at != null && next.trashed_at == null;
  let { folder_id, workspace_id, trashed_at } = next;
  if (restoring && folder_id != null)
    folder_id = get(folders, liveParent(folders, folder_id))?.id ?? null;
  let folder = get(folders, folder_id);
  if (folder && (restoring || !before || next.folder_id !== before.folder_id)) {
    workspace_id = folder.workspace_id;
  }
  if (workspace_id == null && main !== undefined) workspace_id = main;
  const moved = !before || workspace_id !== before.workspace_id || folder_id !== before.folder_id;
  if (!moved && !restoring) return next;

  const space = get(spaces, workspace_id);
  if (space?.deleted_at != null) {
    if (!restoring && space.deleted_contents === 'trash') trashed_at ??= at;
    else workspace_id = main ?? workspace_id;
  }
  if (folder && trashed_at == null) {
    if (folder.workspace_id !== workspace_id) folder_id = null;
    else {
      const seen = new Set<string>();
      while (folder && folder.deleted_at != null) {
        if (seen.has(folder.id)) {
          folder_id = null;
          break;
        }
        if (folder.deleted_contents === 'trash') {
          trashed_at = at;
          break;
        }
        seen.add(folder.id);
        folder_id = folder.parent_id ?? null;
        folder = get(folders, folder_id);
      }
    }
  }
  return { ...next, folder_id, workspace_id, trashed_at };
}
