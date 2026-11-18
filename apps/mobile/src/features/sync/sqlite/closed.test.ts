import type { LocalStore, NewOp, SyncConflict } from '@cache/core';
import { describe, expect, it, vi } from 'vitest';
import type { SqlDriver } from './driver';
import { ALL_TABLES } from './schema';
import { openSqliteStore } from './store';
import { openNodeDriver } from './testDriver';

const op = (body: string, over: Partial<NewOp> = {}): NewOp => ({
  table: 'notes',
  id: 'n1',
  kind: 'update',
  patch: { body },
  baseUpdatedAt: 'u1',
  baseBody: 'base',
  at: 'now',
  origin: 'tab',
  ...over,
});

const conflict: SyncConflict = {
  table: 'notes',
  id: 'n1',
  mine: 'm',
  theirs: 't',
  base: null,
  theirsUpdatedAt: 'u',
  editedBy: null,
  mineOffline: false,
  at: 'now',
};

const wrap = {
  wrapped_key: 'a',
  nonce: 'b',
  kdf_salt: 'c',
  kdf_params: { m: 1, t: 1, p: 1, dkLen: 32 },
};

/** Counts what each table holds the moment the connection is closed. */
async function watched() {
  const inner = openNodeDriver();
  const left: Record<string, number> = {};
  const driver: SqlDriver = {
    ...inner,
    close: async () => {
      for (const table of ALL_TABLES) {
        const row = await inner.getFirst<{ n: number }>(`SELECT count(*) AS n FROM ${table}`);
        left[table] = row?.n ?? -1;
      }
      await inner.close();
    },
  };
  return { driver, left, inner };
}

/** Every call that changes the copy. */
const writes = (store: LocalStore): (() => Promise<unknown>)[] => [
  () => store.putRows('notes', [{ id: 'x', updated_at: 'u' }]),
  () => store.deleteRows('notes', ['x']),
  () => store.replaceRows('notes', []),
  () => store.enqueue(op('late')),
  () => store.mutateQueue(() => ({ append: [op('late')] })),
  () => store.updateOp({ ...op('late'), seq: 1 }),
  () => store.removeOp(1),
  () => store.putConflict(conflict),
  () => store.removeConflict('notes', 'n1'),
  () => store.setMeta('k', 1),
  () => store.deleteMeta('k'),
  () => store.writeSecretRows('vault_items', [], ['a']),
  () => store.setKeyWrap(wrap),
  () => store.writePieces('notes', 'n1', null, []),
  () => store.clearPieces(),
];

describe('a wiped SQLite store', () => {
  it('lets nothing land from a write that was already on its way', async () => {
    const { driver, left } = await watched();
    const destroy = vi.fn(async () => undefined);
    const store = await openSqliteStore(driver, { destroy });
    await store.putRows('notes', [{ id: 'a', updated_at: 'u', body: 'kept until wiped' }]);

    const inFlight = [
      store.enqueue(op('late 1')),
      store.putRows('notes', [{ id: 'b', updated_at: 'u' }]),
      store.mutateQueue(() => ({ append: [op('late 2')] })),
      store.setKeyWrap(wrap),
    ].map((p) =>
      p.then(
        () => 'landed',
        () => 'refused',
      ),
    );
    const wiping = store.wipe();
    const after = writes(store).map((w) =>
      w().then(
        () => 'landed',
        () => 'refused',
      ),
    );
    await wiping;

    // whatever the early ones did, the wipe ran after them and left every table empty
    expect(await Promise.all(inFlight)).toHaveLength(4);
    expect(left).toEqual(Object.fromEntries(ALL_TABLES.map((t) => [t, 0])));
    expect(new Set(await Promise.all(after))).toEqual(new Set(['refused']));
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('rolls back a transaction that was open when the store closed', async () => {
    const { driver, left } = await watched();
    let reached = () => undefined as void;
    const started = new Promise<void>((resolve) => (reached = resolve));
    let release = () => undefined as void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const gated: SqlDriver = {
      ...driver,
      run: async (sql, params) => {
        if (!sql.startsWith('INSERT INTO queue')) return driver.run(sql, params);
        const result = await driver.run(sql, params);
        reached();
        await gate;
        return result;
      },
    };
    const store = await openSqliteStore(gated);
    const writing = store.enqueue(op('half written')).then(
      () => 'landed',
      () => 'refused',
    );
    await started;
    store.close?.();
    release();
    expect(await writing).toBe('refused');
    await vi.waitFor(() => expect(left.queue).toBe(0));
  });

  it('refuses every write and read after close, and after a wipe', async () => {
    const closed = await openSqliteStore(openNodeDriver());
    closed.close?.();
    const wiped = await openSqliteStore(openNodeDriver());
    await wiped.wipe();
    for (const store of [closed, wiped]) {
      for (const write of writes(store)) await expect(write()).rejects.toThrow();
      await expect(store.getRows('notes')).rejects.toThrow();
      await expect(store.getKeyWrap()).rejects.toThrow();
    }
  });

  it('still removes the file when the rows could not be cleared, and wipes twice quietly', async () => {
    const inner = openNodeDriver();
    const broken: SqlDriver = {
      ...inner,
      exec: async (sql) => {
        if (sql.startsWith('DELETE FROM')) throw new Error('disk full');
        await inner.exec(sql);
      },
    };
    const destroy = vi.fn(async () => undefined);
    const store = await openSqliteStore(broken, { destroy });
    await expect(store.wipe()).rejects.toThrow('disk full');
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(inner.closed()).toBe(true);
    await store.wipe();
    expect(destroy).toHaveBeenCalledTimes(2);
  });
});

describe('the SQLite store over a file that cannot be read', () => {
  it('fails to open instead of crashing, and closes the connection', async () => {
    const inner = openNodeDriver();
    const unreadable: SqlDriver = {
      ...inner,
      getFirst: async () => {
        throw new Error('file is not a database');
      },
    };
    await expect(openSqliteStore(unreadable)).rejects.toThrow('not a database');
    expect(inner.closed()).toBe(true);
  });

  it('refuses a file written by a newer version', async () => {
    const inner = openNodeDriver();
    await inner.exec('PRAGMA user_version = 99');
    await expect(openSqliteStore(inner)).rejects.toThrow('newer');
    expect(inner.closed()).toBe(true);
  });
});
