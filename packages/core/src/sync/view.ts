import { joinedTags, TAG_JOIN } from './content';
import { cascadeFolder } from './folderCascade';
import { isPlain, type QueuedOp, type ServerRow, type SyncTable, type ViewRow } from './types';

function newRow(op: QueuedOp, table: SyncTable): ServerRow {
  if (table === 'folders') {
    return {
      name: '',
      parent_id: null,
      deleted_at: null,
      deleted_contents: null,
      created_at: op.at,
      updated_at: op.at,
      ...op.patch,
      id: op.id,
    };
  }
  if (table === 'workspaces') {
    return {
      name: '',
      is_main: false,
      position: 0,
      deleted_at: null,
      deleted_contents: null,
      created_at: op.at,
      updated_at: op.at,
      ...op.patch,
      id: op.id,
    };
  }
  const notesOnly =
    table === 'notes'
      ? {
          pinned: false,
          tint: null,
          archived_at: null,
          remind_at: null,
          ai_excluded: false,
          folder_id: null,
        }
      : { from_note_id: null, ai_excluded: false, folder_id: null };
  return {
    created_at: op.at,
    updated_at: op.at,
    trashed_at: null,
    edited_by: null,
    ...notesOnly,
    ...op.patch,
    id: op.id,
  };
}

const snapshotBase = (row: ServerRow): ViewRow['base'] =>
  typeof row.body === 'string' ? { updatedAt: row.updated_at, body: row.body } : null;

const snapshotOf = (row: ServerRow): ViewRow['snapshot'] =>
  typeof row.body === 'string'
    ? {
        updatedAt: row.updated_at,
        body: row.body,
        editedBy: typeof row.edited_by === 'string' ? row.edited_by : null,
      }
    : null;

function withTags(row: ServerRow, table: SyncTable): ServerRow {
  return !isPlain(table) && typeof row.body === 'string'
    ? { ...row, ...joinedTags(table, row.body) }
    : row;
}

/** What the user sees: the server snapshot with the queued local operations applied on top. */
export function applyQueue(snapshot: ServerRow[], queue: QueuedOp[], table: SyncTable): ViewRow[] {
  const rows = new Map<string, ViewRow>(
    snapshot.map((r) => [
      r.id,
      { ...r, pending: false, base: snapshotBase(r), snapshot: snapshotOf(r) },
    ]),
  );
  const textEdited = new Set<string>();
  for (const op of queue) {
    if (op.table !== table) continue;
    const current = rows.get(op.id);
    if (op.kind === 'delete') {
      rows.delete(op.id);
    } else if (op.kind === 'create' && !current) {
      rows.set(op.id, {
        ...withTags(newRow(op, table), table),
        pending: true,
        base: null,
        snapshot: null,
      });
    } else if (current) {
      let base = current.base;
      if (typeof op.patch.body === 'string' && !textEdited.has(op.id)) {
        textEdited.add(op.id);
        base =
          op.baseUpdatedAt !== null && op.baseBody !== null
            ? { updatedAt: op.baseUpdatedAt, body: op.baseBody }
            : null;
      }
      const merged: ServerRow = { ...current, ...op.patch };
      if (table === 'folders') cascadeFolder(rows, current, op.patch);
      if ('body' in op.patch) merged.updated_at = op.at;
      const needsTags = !isPlain(table) && ('body' in op.patch || !(TAG_JOIN[table] in merged));
      const next = needsTags ? withTags(merged, table) : merged;
      rows.set(op.id, { ...next, pending: true, base, snapshot: current.snapshot });
    }
  }
  return [...rows.values()];
}
