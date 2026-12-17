import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { extractTags } from '../src/notes/text';
import { ApiError } from '../src/request';
import type { SyncRemote } from '../src/sync/remote';
import { isContentTable, type ServerRow, type SyncTable } from '../src/sync/types';

export const networkError = () => new ApiError('Failed to fetch', 0, '');
export const permanentError = () => new ApiError('refused', 400, '23514');
export const brokenReference = () => new ApiError('foreign key', 409, '23503');
export const transientError = () => new ApiError('unavailable', 503, '');

const JOIN = { notes: 'note_tags', docs: 'doc_tags' } as const;

/** An in-memory stand-in for the server: updated_at moves on every write, like the trigger does. */
export function createFakeServer() {
  const rows: Record<SyncTable, Map<string, ServerRow>> = {
    notes: new Map(),
    docs: new Map(),
    workspaces: new Map(),
    folders: new Map(),
    images: new Map(),
  };
  let clock = 0;
  const stamp = () => `2026-11-11T10:00:00.${String(++clock).padStart(6, '0')}+00:00`;
  const log: string[] = [];
  const failures: unknown[] = [];
  const state = {
    down: false,
    gate: null as null | Promise<void>,
    gateHit: false,
    /** syncTags fails while set */
    failTags: false,
    /** The next insert lands on the server but the answer is lost on the way. */
    loseInsertAnswer: false,
    /** An insert (alone or in a batch) of these ids is refused for good. */
    refuse: new Set<string>(),
  };

  const joined = (table: SyncTable, body: unknown) =>
    !isContentTable(table)
      ? {}
      : { [JOIN[table]]: extractTags(String(body ?? '')).map((name) => ({ tags: { name } })) };

  async function enter(call: string) {
    log.push(call);
    if (state.down) throw networkError();
    const next = failures.shift();
    if (next) throw next;
  }

  /** A folder names its workspace; one that is deleted lands the item as it was deleted. */
  const inFolder = (next: ServerRow, before: ServerRow | null): ServerRow => {
    let folder = typeof next.folder_id === 'string' ? rows.folders.get(next.folder_id) : undefined;
    if (!folder || (before && before.folder_id === next.folder_id)) return next;
    let moved: ServerRow = { ...next, workspace_id: folder.workspace_id };
    while (folder?.deleted_at) {
      if (folder.deleted_contents === 'trash') {
        return { ...moved, trashed_at: moved.trashed_at ?? stamp() };
      }
      folder =
        typeof folder.parent_id === 'string' ? rows.folders.get(folder.parent_id) : undefined;
      moved = { ...moved, folder_id: folder?.id ?? null };
    }
    return moved;
  };

  /** What workspace_resolve does to a note or doc put into a deleted workspace (restores aside). */
  const placed = (put: ServerRow, before: ServerRow | null): ServerRow => {
    const next = inFolder(put, before);
    if (before && before.workspace_id === next.workspace_id) return next;
    const space = rows.workspaces.get(String(next.workspace_id));
    if (!space?.deleted_at) return next;
    if (space.deleted_contents === 'trash')
      return { ...next, trashed_at: next.trashed_at ?? stamp() };
    const main = [...rows.workspaces.values()].find((w) => w.is_main)?.id;
    return { ...next, workspace_id: main };
  };

  const build = (table: SyncTable, row: Record<string, unknown>) => {
    const made = {
      created_at: stamp(),
      edited_by: null,
      trashed_at: null,
      ...row,
      updated_at: stamp(),
      ...joined(table, row.body),
    } as unknown as ServerRow;
    const created = isContentTable(table) ? placed(made, null) : made;
    rows[table].set(created.id, created);
    return created;
  };

  const get = (table: SyncTable, id: string) => rows[table].get(id) ?? null;

  /** What the server's trigger does when a workspace is deleted. */
  const deleteWorkspaceContents = (id: string, space: ServerRow) => {
    const main = [...rows.workspaces.values()].find((w) => w.is_main)?.id;
    for (const table of ['notes', 'docs'] as const) {
      for (const [key, r] of rows[table]) {
        if (r.workspace_id !== id) continue;
        if (space.deleted_contents !== 'trash' && r.trashed_at) continue;
        const moved =
          space.deleted_contents === 'trash'
            ? { trashed_at: r.trashed_at ?? stamp() }
            : { workspace_id: main };
        rows[table].set(key, { ...r, ...moved, updated_at: stamp() });
      }
    }
  };

  /** The foreign keys of folders and of the places notes and docs point at. */
  const dangling = (table: SyncTable, row: Record<string, unknown>): boolean =>
    (table !== 'workspaces' &&
      typeof row.workspace_id === 'string' &&
      !rows.workspaces.has(row.workspace_id)) ||
    (table === 'folders' &&
      typeof row.parent_id === 'string' &&
      !rows.folders.has(row.parent_id)) ||
    (isContentTable(table) &&
      typeof row.folder_id === 'string' &&
      !rows.folders.has(row.folder_id));

  /** What delete_folder does: contents (and subfolders) move up a level or go to the trash. */
  const deleteFolderContents = (id: string, folder: ServerRow) => {
    const trash = folder.deleted_contents === 'trash';
    const subs = [...rows.folders.values()].filter((f) => f.parent_id === id && !f.deleted_at);
    for (const sub of subs) {
      const moved = trash
        ? { deleted_at: folder.deleted_at, deleted_contents: 'trash' }
        : { parent_id: folder.parent_id ?? null };
      rows.folders.set(sub.id, { ...sub, ...moved, updated_at: stamp() });
      if (trash) deleteFolderContents(sub.id, rows.folders.get(sub.id) as ServerRow);
    }
    for (const table of ['notes', 'docs'] as const) {
      for (const [key, r] of rows[table]) {
        if (r.folder_id !== id) continue;
        const moved = trash
          ? { trashed_at: r.trashed_at ?? stamp() }
          : { folder_id: folder.parent_id ?? null };
        rows[table].set(key, { ...r, ...moved, updated_at: stamp() });
      }
    }
  };

  const remote: SyncRemote = {
    async pull(table) {
      await enter('pull');
      return [...rows[table].values()].map((r) => ({ ...r }));
    },
    async fetch(table, id) {
      await enter('fetch');
      const r = get(table, id);
      return r ? { ...r } : null;
    },
    async insertMany(table, list) {
      await enter('insertMany');
      if (list.some((r) => state.refuse.has(String(r.id)))) throw permanentError();
      if (list.some((r) => dangling(table, r))) throw brokenReference();
      if (list.some((r) => get(table, String(r.id)))) throw new ApiError('duplicate', 409, '23505');
      return list.map((r) => ({ ...build(table, r) }));
    },
    async insert(table, row) {
      await enter('insert');
      if (state.refuse.has(String(row.id))) throw permanentError();
      const existing = get(table, String(row.id));
      if (existing) return { ...existing };
      if (dangling(table, row)) throw brokenReference();
      if (table === 'docs' && row.from_note_id && !rows.notes.has(String(row.from_note_id))) {
        throw brokenReference();
      }
      // an image's parent must be on the server
      if (
        table === 'images' &&
        ((row.note_id && !rows.notes.has(String(row.note_id))) ||
          (row.doc_id && !rows.docs.has(String(row.doc_id))))
      ) {
        throw brokenReference();
      }
      const created = build(table, row);
      if (state.loseInsertAnswer) {
        state.loseInsertAnswer = false;
        throw networkError();
      }
      return { ...created };
    },
    async update(table, id, patch, base) {
      await enter('update:start');
      if (state.gate) {
        state.gateHit = true;
        await state.gate;
      }
      log.push('update:end');
      const row = get(table, id);
      if (!row || (base !== null && row.updated_at !== base)) return null;
      if (dangling(table, patch)) throw brokenReference();
      const written = { ...row, ...patch, updated_at: stamp() } as ServerRow;
      const next = isContentTable(table) ? placed(written, row) : written;
      if ('body' in patch) next.edited_by = 'this-device';
      rows[table].set(id, next);
      if (table === 'workspaces' && patch.deleted_at) deleteWorkspaceContents(id, next);
      if (table === 'folders' && patch.deleted_at) deleteFolderContents(id, next);
      return { ...next };
    },
    async remove(table, id) {
      await enter('remove');
      rows[table].delete(id);
    },
    async syncTagsMany(table, items) {
      await enter('syncTagsMany');
      if (state.failTags) throw transientError();
      for (const { id, body } of items) {
        const row = get(table, id);
        if (row) rows[table].set(id, { ...row, ...joined(table, body) });
      }
    },
    async syncTags(table, id, body) {
      await enter('syncTags');
      if (state.failTags) throw transientError();
      const row = get(table, id);
      if (row) rows[table].set(id, { ...row, ...joined(table, body) });
    },
  };

  return {
    remote,
    log,
    state,
    rows,
    get,
    failNext: (e: unknown, times = 1) => {
      for (let i = 0; i < times; i++) failures.push(e);
    },
    seed(table: SyncTable, row: Record<string, unknown> & { id: string }) {
      const text = isContentTable(table)
        ? { title: '', body: '', trashed_at: null, edited_by: null }
        : {};
      const full = {
        ...text,
        created_at: stamp(),
        ...(table === 'notes' ? { pinned: false, kind: 'text' } : {}),
        ...row,
        updated_at: stamp(),
      } as ServerRow;
      rows[table].set(row.id, { ...full, ...joined(table, full.body) });
    },
    /** Another device writes: updated_at moves; edited_by only when the text changes. */
    external(table: SyncTable, id: string, patch: Record<string, unknown>, editedBy?: string) {
      const row = get(table, id);
      if (!row) throw new Error('no such row');
      const next = { ...row, ...patch, updated_at: stamp() } as ServerRow;
      if ('body' in patch) next.edited_by = editedBy ?? 'other-device';
      rows[table].set(id, next);
    },
    gateUpdates() {
      let release = () => {};
      state.gate = new Promise<void>((r) => (release = r));
      state.gateHit = false;
      return () => {
        state.gate = null;
        release();
      };
    },
  };
}

/** An engine on a memory store against the fake server, clock ticking a second per call. */
export function createHarness(opts: { start?: boolean } = {}) {
  const store = createMemoryStore();
  const server = createFakeServer();
  let tick = 0;
  const engine = createSyncEngine({
    store,
    remote: server.remote,
    now: () => new Date(Date.UTC(2026, 10, 11, 12, 0, tick++)),
  });
  if (opts.start) engine.start();
  return { store, server, engine };
}

/** Seeds the server and pulls it into the local snapshot. */
export async function harnessWithNote(body: string, id = 'n1') {
  const s = createHarness();
  s.server.seed('notes', { id, body, title: body.split('\n')[0] ?? '' });
  await s.engine.pull();
  return s;
}
