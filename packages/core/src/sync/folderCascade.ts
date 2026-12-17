import type { ServerRow } from './types';

/** Cascades replace projected rows and preserve their text bases and other view metadata. */
export function changeRows<T extends ServerRow>(
  rows: Map<string, T>,
  keep: (row: T) => boolean,
  patch: Record<string, unknown>,
): void {
  for (const [id, row] of rows) if (keep(row)) rows.set(id, { ...row, ...patch });
}

function subtree<T extends ServerRow>(
  rows: Map<string, T>,
  id: string,
  follow: (row: T) => boolean,
): Set<string> {
  const children = new Map<string, string[]>();
  for (const row of rows.values()) {
    if (typeof row.parent_id !== 'string' || !follow(row)) continue;
    const siblings = children.get(row.parent_id);
    if (siblings) siblings.push(row.id);
    else children.set(row.parent_id, [row.id]);
  }
  const found = new Set([id]);
  for (const parent of found) {
    for (const child of children.get(parent) ?? []) found.add(child);
  }
  return found;
}

/** A second delete keeps the original stamp and mode. An undo clears both. */
export function deletionState(before: ServerRow, next: ServerRow): ServerRow {
  if (next.deleted_at == null) return { ...next, deleted_contents: null };
  return {
    ...next,
    deleted_at: before.deleted_at ?? next.deleted_at,
    deleted_contents: before.deleted_at == null ? next.deleted_contents : before.deleted_contents,
  };
}

/** Mirror the folder triggers, including their effects on the notes or docs projected here. */
export function cascadeFolder<T extends ServerRow>(
  folders: Map<string, T>,
  items: Map<string, T> | undefined,
  before: ServerRow,
  next: ServerRow,
): void {
  if (before.deleted_at == null && next.deleted_at != null) {
    if (next.deleted_contents === 'trash') {
      const inside = subtree(folders, next.id, () => true);
      changeRows(folders, (r) => r.id !== next.id && inside.has(r.id) && r.deleted_at == null, {
        deleted_at: next.deleted_at,
        deleted_contents: 'trash',
      });
      if (items) {
        changeRows(
          items,
          (r) => r.trashed_at == null && typeof r.folder_id === 'string' && inside.has(r.folder_id),
          { trashed_at: next.deleted_at },
        );
      }
    } else {
      const parent = next.parent_id ?? null;
      changeRows(folders, (r) => r.parent_id === next.id && r.deleted_at == null, {
        parent_id: parent,
      });
      if (items) {
        changeRows(items, (r) => r.folder_id === next.id && r.trashed_at == null, {
          folder_id: parent,
        });
      }
    }
  } else if (
    before.deleted_at != null &&
    before.deleted_contents === 'trash' &&
    before.deleted_at !== next.deleted_at
  ) {
    const withRoot = subtree(
      folders,
      next.id,
      (r) => r.deleted_at === before.deleted_at && r.deleted_contents === 'trash',
    );
    changeRows(folders, (r) => r.id !== next.id && withRoot.has(r.id), {
      deleted_at: next.deleted_at,
      deleted_contents: next.deleted_at == null ? null : 'trash',
    });
  }
}
