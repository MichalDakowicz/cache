import { extractTags } from '../src/notes/text';
import { ApiError } from '../src/request';
import type { SyncRemote } from '../src/sync/remote';
import type { ServerRow, SyncTable } from '../src/sync/types';

export const networkError = () => new ApiError('Failed to fetch', 0, '');
export const permanentError = () => new ApiError('refused', 400, '23514');
export const transientError = () => new ApiError('unavailable', 503, '');

const JOIN = { notes: 'note_tags', docs: 'doc_tags' } as const;

/** An in-memory stand-in for the server: updated_at moves on every write, like the trigger does. */
export function createFakeServer() {
  const rows: Record<SyncTable, Map<string, ServerRow>> = { notes: new Map(), docs: new Map() };
  let clock = 0;
  const stamp = () => `2026-11-11T10:00:00.${String(++clock).padStart(6, '0')}+00:00`;
  const log: string[] = [];
  const failures: unknown[] = [];
  const state = { down: false, gate: null as null | Promise<void>, gateHit: false };

  const joined = (table: SyncTable, body: unknown) => ({
    [JOIN[table]]: extractTags(String(body ?? '')).map((name) => ({ tags: { name } })),
  });

  async function enter(call: string) {
    log.push(call);
    if (state.down) throw networkError();
    const next = failures.shift();
    if (next) throw next;
  }

  const get = (table: SyncTable, id: string) => rows[table].get(id) ?? null;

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
    async insert(table, row) {
      await enter('insert');
      const existing = get(table, String(row.id));
      if (existing) return { ...existing };
      const created = {
        created_at: stamp(),
        edited_by: null,
        trashed_at: null,
        ...row,
        updated_at: stamp(),
        ...joined(table, row.body),
      } as unknown as ServerRow;
      rows[table].set(created.id, created);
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
      const next = { ...row, ...patch, updated_at: stamp() } as ServerRow;
      if ('body' in patch) next.edited_by = 'this-device';
      rows[table].set(id, next);
      return { ...next };
    },
    async remove(table, id) {
      await enter('remove');
      rows[table].delete(id);
    },
    async syncTags(table, id, body) {
      await enter('syncTags');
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
      const full = {
        title: '',
        body: '',
        created_at: stamp(),
        trashed_at: null,
        edited_by: null,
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
