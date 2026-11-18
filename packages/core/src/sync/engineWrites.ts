import { randomUuid } from '../randomToken';
import { withDerived } from './content';
import type { NewOp } from './coalesce';
import type { SyncEngine } from './engineTypes';
import { newerBase, type LastOwn } from './lastOwn';
import type { LocalStore } from './localStore';
import { addTombstone, clearTombstone, isTombstoned } from './tombstones';
import type { SyncTable } from './types';

export interface WriteContext {
  store: LocalStore;
  now: () => Date;
  lastOwn: LastOwn;
  enqueue: (op: NewOp) => Promise<void>;
  enqueueMany: (ops: NewOp[]) => Promise<void>;
  changed: () => Promise<void>;
  schedulePush: () => void;
  row: SyncEngine['row'];
}

type Writes = Pick<
  SyncEngine,
  'create' | 'createMany' | 'update' | 'remove' | 'retryFailed' | 'discard' | 'adoptBase'
>;

/** The local writes: each is durable once its promise resolves; the push follows on its own. */
export function createWrites(c: WriteContext): Writes {
  const { store, lastOwn } = c;
  const opsOf = async (table: SyncTable, id: string) =>
    (await store.getQueue()).filter((o) => o.table === table && o.id === id);

  return {
    async create(table, patch, id = randomUuid()) {
      await clearTombstone(store, table, id);
      await c.enqueue({
        table,
        id,
        kind: 'create',
        patch: withDerived(table, patch, true),
        baseUpdatedAt: null,
        baseBody: null,
        at: c.now().toISOString(),
      });
      const created = await c.row(table, id);
      if (!created) throw new Error('The new row is missing from the local copy');
      return created;
    },

    async createMany(table, patches) {
      const at = c.now().toISOString();
      await c.enqueueMany(
        patches.map((patch) => ({
          table,
          id: randomUuid(),
          kind: 'create' as const,
          patch: withDerived(table, patch, true),
          baseUpdatedAt: null,
          baseBody: null,
          at,
        })),
      );
      return patches.length;
    },

    async update(table, id, patch, opts) {
      if (await isTombstoned(store, table, id)) return;
      const snap = await store.getRow(table, id);
      // no local row (the copy was wiped, or the row is gone): what we remembered no longer holds
      if (!snap) await lastOwn.delete(table, id);
      const text =
        typeof patch.body === 'string'
          ? (newerBase(opts?.base, await lastOwn.get(table, id)) ??
            (typeof snap?.body === 'string'
              ? { updatedAt: snap.updated_at, body: snap.body }
              : undefined))
          : undefined;
      await c.enqueue({
        table,
        id,
        kind: 'update',
        patch: withDerived(table, patch, false),
        baseUpdatedAt: text?.updatedAt ?? snap?.updated_at ?? null,
        baseBody: text?.body ?? null,
        at: c.now().toISOString(),
      });
    },

    async remove(table, id) {
      const snap = await store.getRow(table, id);
      await addTombstone(store, table, id);
      await lastOwn.delete(table, id);
      await c.enqueue({
        table,
        id,
        kind: 'delete',
        patch: {},
        baseUpdatedAt: snap?.updated_at ?? null,
        baseBody: null,
        at: c.now().toISOString(),
      });
      // a deleted row has nothing left to resolve
      for (const op of await opsOf(table, id)) if (op.state) await store.removeOp(op.seq);
      await store.removeConflict(table, id);
      await c.changed();
    },

    async adoptBase(table, id, base) {
      const own = await lastOwn.get(table, id);
      if (newerBase(base, own) === base) await lastOwn.set(table, id, base);
    },

    async retryFailed() {
      let revived = 0;
      for (const op of await store.getQueue()) {
        if (op.state !== 'parked-failed') continue;
        const ready = { ...op, attempts: 0 };
        delete ready.state;
        await store.updateOp(ready);
        revived++;
      }
      if (!revived) return;
      await c.changed();
      c.schedulePush();
    },

    async discard(table, id) {
      for (const op of await opsOf(table, id)) await store.removeOp(op.seq);
      await store.removeConflict(table, id);
      await lastOwn.delete(table, id);
      await c.changed();
    },
  };
}
