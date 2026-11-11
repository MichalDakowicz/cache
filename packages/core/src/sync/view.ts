import { joinedTags, TAG_JOIN } from './content';
import type { QueuedOp, ServerRow, SyncTable, ViewRow } from './types';

function newRow(op: QueuedOp, table: SyncTable): ServerRow {
  const notesOnly =
    table === 'notes'
      ? { pinned: false, tint: null, archived_at: null, remind_at: null }
      : { from_note_id: null };
  return {
    created_at: op.at,
    trashed_at: null,
    edited_by: null,
    ...notesOnly,
    ...op.patch,
    id: op.id,
    updated_at: op.at,
  };
}

function withTags(row: ServerRow, table: SyncTable): ServerRow {
  return typeof row.body === 'string' ? { ...row, ...joinedTags(table, row.body) } : row;
}

/** What the user sees: the server snapshot with the queued local operations applied on top. */
export function applyQueue(snapshot: ServerRow[], queue: QueuedOp[], table: SyncTable): ViewRow[] {
  const rows = new Map<string, ViewRow>(snapshot.map((r) => [r.id, { ...r, pending: false }]));
  for (const op of queue) {
    if (op.table !== table) continue;
    const current = rows.get(op.id);
    if (op.kind === 'delete') {
      rows.delete(op.id);
    } else if (op.kind === 'create' && !current) {
      rows.set(op.id, { ...withTags(newRow(op, table), table), pending: true });
    } else if (current) {
      const merged: ServerRow = { ...current, ...op.patch };
      if ('body' in op.patch) merged.updated_at = op.at;
      const needsTags = 'body' in op.patch || !(TAG_JOIN[table] in merged);
      rows.set(op.id, { ...(needsTags ? withTags(merged, table) : merged), pending: true });
    }
  }
  return [...rows.values()];
}
