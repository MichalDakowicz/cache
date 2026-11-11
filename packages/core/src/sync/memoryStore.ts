import type { SecretRowRecord, StoredKeyWrap } from '../secrets/copy';
import { coalesce } from './coalesce';
import type { LocalStore } from './localStore';
import type { QueuedOp, ServerRow, SyncConflict, SyncTable } from './types';

const copy = <T>(v: T): T => structuredClone(v);

/** Same contract as the IndexedDB store, in memory: tests, and the fallback when IndexedDB is missing. */
export function createMemoryStore(): LocalStore {
  const rows: Record<SyncTable, Map<string, ServerRow>> = { notes: new Map(), docs: new Map() };
  let queue: QueuedOp[] = [];
  let nextSeq = 1;
  const conflicts = new Map<string, SyncConflict>();
  const meta = new Map<string, unknown>();
  const secretRows = new Map<string, SecretRowRecord>();
  let keyWrap: StoredKeyWrap | null = null;
  const ckey = (table: SyncTable, id: string) => `${table}:${id}`;

  return {
    getRows: async (table) => [...rows[table].values()].map(copy),
    getRow: async (table, id) => {
      const row = rows[table].get(id);
      return row ? copy(row) : null;
    },
    putRows: async (table, list) => {
      for (const r of list) rows[table].set(r.id, copy(r));
    },
    deleteRows: async (table, ids) => {
      for (const id of ids) rows[table].delete(id);
    },
    replaceRows: async (table, list) => {
      rows[table] = new Map(list.map((r) => [r.id, copy(r)]));
    },
    enqueue: async (op, opts) => {
      const plan = coalesce(queue, copy(op), opts?.busySeq);
      const gone = new Set(plan.remove);
      queue = queue.filter((q) => !gone.has(q.seq));
      if (plan.replace) {
        const at = queue.findIndex((q) => q.seq === plan.replace?.seq);
        queue[at] = copy(plan.replace);
        return copy(plan.replace);
      }
      if (!plan.append) return { ...copy(op), seq: 0 };
      const stored: QueuedOp = { ...plan.append, seq: nextSeq++ };
      queue.push(stored);
      return copy(stored);
    },
    mutateQueue: async (plan) => {
      const changes = plan(queue.map(copy));
      const { remove = [], put = [], append = [] } = changes;
      if (changes.putConflict) {
        conflicts.set(
          ckey(changes.putConflict.table, changes.putConflict.id),
          copy(changes.putConflict),
        );
      }
      if (changes.removeConflict) {
        conflicts.delete(ckey(changes.removeConflict.table, changes.removeConflict.id));
      }
      const gone = new Set(remove);
      queue = queue.filter((q) => !gone.has(q.seq));
      for (const op of put) {
        const at = queue.findIndex((q) => q.seq === op.seq);
        if (at >= 0) queue[at] = copy(op);
      }
      return append.map((op) => {
        const stored: QueuedOp = { ...copy(op), seq: nextSeq++ };
        queue.push(stored);
        return copy(stored);
      });
    },
    getQueue: async () => queue.map(copy),
    updateOp: async (op) => {
      const at = queue.findIndex((q) => q.seq === op.seq);
      if (at >= 0) queue[at] = copy(op);
    },
    removeOp: async (seq) => {
      queue = queue.filter((q) => q.seq !== seq);
    },
    getConflicts: async () => [...conflicts.values()].map(copy),
    putConflict: async (c) => {
      conflicts.set(ckey(c.table, c.id), copy(c));
    },
    removeConflict: async (table, id) => {
      conflicts.delete(ckey(table, id));
    },
    getMeta: async <T>(key: string) => copy(meta.get(key)) as T | undefined,
    setMeta: async (key, value) => {
      meta.set(key, copy(value));
    },
    deleteMeta: async (key) => {
      meta.delete(key);
    },
    metaKeys: async (prefix) => [...meta.keys()].filter((k) => k.startsWith(prefix)),
    getSecretRows: async (table) =>
      [...secretRows.values()].filter((r) => r.table === table).map(copy),
    writeSecretRows: async (table, put, removeIds) => {
      for (const id of removeIds) secretRows.delete(`${table}:${id}`);
      for (const r of put) secretRows.set(`${table}:${r.id}`, copy(r));
    },
    getKeyWrap: async () => (keyWrap ? copy(keyWrap) : null),
    setKeyWrap: async (wrap) => {
      keyWrap = copy(wrap);
    },
    wipe: async () => {
      secretRows.clear();
      keyWrap = null;
      rows.notes.clear();
      rows.docs.clear();
      queue = [];
      conflicts.clear();
      meta.clear();
    },
  };
}
