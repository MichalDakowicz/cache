import type { ServerRow } from './types';

/**
 * What the server's folder triggers do to the folders around one that a queued write deletes or
 * restores, so the view shows it before the write is sent. A delete with 'trash' deletes the live
 * folders below it with it; one that moves puts its live subfolders one level up. A restore brings
 * back the folders that were deleted with it (same time, 'trash'). `before` is the folder as it
 * was when the write came; the rows are replaced, never changed.
 */
export function cascadeFolder<T extends ServerRow>(
  rows: Map<string, T>,
  before: ServerRow,
  patch: Record<string, unknown>,
): void {
  if (!('deleted_at' in patch)) return;
  const below = (id: string, keep: (r: T) => boolean): T[] =>
    [...rows.values()].filter((r) => r.parent_id === id && keep(r));
  const change = (list: T[], next: Record<string, unknown>) => {
    for (const r of list) rows.set(r.id, { ...r, ...next });
  };
  if (before.deleted_at == null && patch.deleted_at != null) {
    if (patch.deleted_contents === 'trash') {
      const marks = { deleted_at: patch.deleted_at, deleted_contents: 'trash' };
      for (let level = below(before.id, (r) => r.deleted_at == null); level.length > 0;) {
        change(level, marks);
        level = level.flatMap((r) => below(r.id, (c) => c.deleted_at == null));
      }
    } else {
      change(
        below(before.id, (r) => r.deleted_at == null),
        { parent_id: before.parent_id ?? null },
      );
    }
  } else if (before.deleted_at != null && patch.deleted_at == null) {
    const same = (r: T) => r.deleted_at === before.deleted_at && r.deleted_contents === 'trash';
    for (let level = below(before.id, same); level.length > 0;) {
      change(level, { deleted_at: null, deleted_contents: null });
      level = level.flatMap((r) => below(r.id, same));
    }
  }
}
