import { joinedTags, TAG_JOIN } from './content';
import { cascadeFolder, deletionState } from './folderCascade';
import type { LocalStore } from './localStore';
import { changesHierarchy, writesPlacement } from './placementOps';
import { cascadeWorkspace, placeFolder, placeItem } from './placementView';
import {
  isContentTable,
  isPlace,
  type QueuedOp,
  type ServerRow,
  type SyncTable,
  type ViewRow,
} from './types';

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
  if (table === 'images') {
    return {
      note_id: null,
      doc_id: null,
      width: null,
      height: null,
      original_name: null,
      missing_since: null,
      gone_at: null,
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
  return isContentTable(table) && typeof row.body === 'string'
    ? { ...row, ...joinedTags(table, row.body) }
    : row;
}

function fromSnapshot(snapshot: ServerRow[]): Map<string, ViewRow> {
  return new Map(
    snapshot.map((r) => [
      r.id,
      { ...r, pending: false, base: snapshotBase(r), snapshot: snapshotOf(r) },
    ]),
  );
}

/** What the user sees: the snapshots with the queued writes and their cascades applied in order. */
export function applyQueue(
  snapshot: ServerRow[],
  queue: QueuedOp[],
  table: SyncTable,
  places?: { folders: ServerRow[]; workspaces: ServerRow[] },
): ViewRow[] {
  const rows = fromSnapshot(snapshot);
  const folders = table === 'folders' ? rows : fromSnapshot(places?.folders ?? []);
  const workspaces = table === 'workspaces' ? rows : fromSnapshot(places?.workspaces ?? []);
  const projected = new Map([[table, rows]]);
  if (places) {
    projected.set('workspaces', workspaces);
    if (table !== 'workspaces') projected.set('folders', folders);
  }
  const items = isContentTable(table) ? rows : undefined;
  const main = (table === 'workspaces' ? snapshot : places?.workspaces)?.find((r) => r.is_main)?.id;
  const textEdited = new Set<string>();
  for (const op of queue) {
    const target = projected.get(op.table);
    if (!target) continue;
    const current = target.get(op.id);
    if (op.kind === 'delete') {
      target.delete(op.id);
      continue;
    }
    if (!current && op.kind !== 'create') continue;
    let merged = current ? { ...current, ...op.patch } : newRow(op, op.table);
    const writesDeleteState = current && 'deleted_at' in op.patch && op.kind === 'update';
    if (writesDeleteState && isPlace(op.table)) merged = deletionState(current, merged);
    if (op.table === 'folders') {
      merged = placeFolder(merged, current, folders, workspaces, main, op.at);
      if (writesDeleteState) cascadeFolder(folders, items, current, merged);
    } else if (op.table === 'workspaces') {
      if (writesDeleteState) cascadeWorkspace(folders, items, current, merged, main);
    } else if (isContentTable(op.table) && places && (!current || writesPlacement(op.patch))) {
      merged = placeItem(merged, current, folders, workspaces, main, op.at);
    }

    let base = current?.base ?? null;
    if (current && typeof op.patch.body === 'string' && !textEdited.has(op.id)) {
      textEdited.add(op.id);
      base =
        op.baseUpdatedAt !== null && op.baseBody !== null
          ? { updatedAt: op.baseUpdatedAt, body: op.baseBody }
          : null;
    }
    if (current && 'body' in op.patch) merged.updated_at = op.at;
    const needsTags =
      isContentTable(op.table) && ('body' in op.patch || !(TAG_JOIN[op.table] in merged));
    const next = needsTags ? withTags(merged, op.table) : merged;
    target.set(op.id, { ...next, pending: true, base, snapshot: current?.snapshot ?? null });
  }
  return [...rows.values()];
}

export async function readView(store: LocalStore, table: SyncTable): Promise<ViewRow[]> {
  const [snapshot, queue] = await Promise.all([store.getRows(table), store.getQueue()]);
  const needsPlaces =
    table !== 'workspaces' &&
    table !== 'images' &&
    queue.some((op) => changesHierarchy(op) || (op.table === table && writesPlacement(op.patch)));
  if (!needsPlaces) return applyQueue(snapshot, queue, table);
  const [workspaces, folders] = await Promise.all([
    store.getRows('workspaces'),
    table === 'folders' ? snapshot : store.getRows('folders'),
  ]);
  return applyQueue(snapshot, queue, table, { workspaces, folders });
}
