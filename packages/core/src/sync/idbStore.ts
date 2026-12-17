// Notes and docs, and vault/env rows only as ciphertext. Vault and env plaintext must never reach
// this database.
import type { SecretRowRecord, StoredKeyWrap } from '../secrets/copy';
import { coalesce } from './coalesce';
import type { LocalStore } from './localStore';
import type { PieceItem, PieceRecord } from './pieceStore';
import type { QueuedOp, ServerRow, SyncConflict, SyncTable } from './types';

const STORES = [
  'notes',
  'docs',
  'workspaces',
  'folders',
  'queue',
  'conflicts',
  'meta',
  'secret_rows',
  'key_wrap',
  'pieces',
  'piece_items',
] as const;
const WRAP_KEY = 'wrap';
type StoreName = (typeof STORES)[number];
const OPEN_TIMEOUT_MS = 3000;

const done = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('IndexedDB request failed'));
  });

function openDb(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const timer = setTimeout(
      () => reject(new Error('The local database is blocked by another tab')),
      OPEN_TIMEOUT_MS,
    );
    const req = indexedDB.open(name, 5);
    // an upgrade keeps what version 1 holds, queue included: each step only adds its stores
    req.onupgradeneeded = (event) => {
      const db = req.result;
      if (event.oldVersion < 1) {
        db.createObjectStore('notes', { keyPath: 'id' });
        db.createObjectStore('docs', { keyPath: 'id' });
        db.createObjectStore('queue', { keyPath: 'seq', autoIncrement: true });
        db.createObjectStore('conflicts', { keyPath: ['table', 'id'] });
        db.createObjectStore('meta');
      }
      if (event.oldVersion < 2) {
        db.createObjectStore('secret_rows', { keyPath: ['table', 'id'] });
        db.createObjectStore('key_wrap');
      }
      if (event.oldVersion < 3) {
        db.createObjectStore('pieces', { keyPath: ['table', 'id', 'chunk'] });
        db.createObjectStore('piece_items', { keyPath: ['table', 'id'] });
      }
      if (event.oldVersion < 4) {
        // rows saved before this have no workspace_id: views read them as Main until the next pull
        db.createObjectStore('workspaces', { keyPath: 'id' });
      }
      if (event.oldVersion < 5) {
        // rows saved before this have no folder_id: they are at the top of their workspace
        db.createObjectStore('folders', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      clearTimeout(timer);
      resolve(req.result);
    };
    req.onerror = () => {
      clearTimeout(timer);
      reject(req.error ?? new Error('Could not open the local database'));
    };
  });
}

/** Removes the database, for sign-out. Resolves once it is gone. */
export function deleteIdbStore(name = 'cache-local'): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve();
      return;
    }
    const timer = setTimeout(
      () => reject(new Error('The local database is blocked by another tab')),
      OPEN_TIMEOUT_MS,
    );
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => {
      clearTimeout(timer);
      resolve();
    };
    req.onerror = () => {
      clearTimeout(timer);
      reject(req.error ?? new Error('Could not delete the local database'));
    };
  });
}

export async function openIdbStore(name = 'cache-local'): Promise<LocalStore> {
  const db = await openDb(name);
  db.onversionchange = () => db.close();

  /** One transaction; it completes (and its writes are durable) before the promise resolves. */
  function run<T>(
    stores: StoreName[],
    mode: IDBTransactionMode,
    fn: (get: (s: StoreName) => IDBObjectStore) => Promise<T>,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let result: T;
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
      fn((s) => tx.objectStore(s)).then(
        (r) => {
          result = r;
        },
        (e: unknown) => {
          reject(e);
          tx.abort();
        },
      );
    });
  }

  return {
    getRows: (table) =>
      run([table], 'readonly', (s) => done(s(table).getAll())) as Promise<ServerRow[]>,
    getRow: async (table, id) =>
      ((await run([table], 'readonly', (s) => done(s(table).get(id)))) as ServerRow | undefined) ??
      null,
    putRows: (table, rows) =>
      run([table], 'readwrite', async (s) => {
        await Promise.all(rows.map((r) => done(s(table).put(r))));
      }),
    deleteRows: (table, ids) =>
      run([table], 'readwrite', async (s) => {
        await Promise.all(ids.map((id) => done(s(table).delete(id))));
      }),
    replaceRows: (table, rows) =>
      run([table], 'readwrite', async (s) => {
        await done(s(table).clear());
        await Promise.all(rows.map((r) => done(s(table).put(r))));
      }),
    enqueue: (op, opts) =>
      run(['queue'], 'readwrite', async (s) => {
        const q = s('queue');
        const queue = (await done(q.getAll())) as QueuedOp[];
        const plan = coalesce(queue, op, opts?.busySeq);
        await Promise.all(plan.remove.map((seq) => done(q.delete(seq))));
        if (plan.replace) {
          await done(q.put(plan.replace));
          return plan.replace;
        }
        if (!plan.append) return { ...op, seq: 0 };
        const seq = (await done(q.add(plan.append))) as number;
        return { ...plan.append, seq };
      }),
    mutateQueue: (plan) =>
      run(['queue', 'conflicts'], 'readwrite', async (s) => {
        const q = s('queue');
        const changes = plan((await done(q.getAll())) as QueuedOp[]);
        const { remove = [], put = [], append = [] } = changes;
        await Promise.all(remove.map((seq) => done(q.delete(seq))));
        await Promise.all(put.map((op) => done(q.put(op))));
        const stored: QueuedOp[] = [];
        for (const op of append) stored.push({ ...op, seq: (await done(q.add(op))) as number });
        if (changes.putConflict) await done(s('conflicts').put(changes.putConflict));
        if (changes.removeConflict) {
          await done(
            s('conflicts').delete([changes.removeConflict.table, changes.removeConflict.id]),
          );
        }
        return stored;
      }),
    getQueue: () =>
      run(['queue'], 'readonly', (s) => done(s('queue').getAll())) as Promise<QueuedOp[]>,
    updateOp: async (op) => {
      await run(['queue'], 'readwrite', async (s) => {
        if (await done(s('queue').getKey(op.seq))) await done(s('queue').put(op));
      });
    },
    removeOp: (seq) =>
      run(['queue'], 'readwrite', async (s) => {
        await done(s('queue').delete(seq));
      }),
    getConflicts: () =>
      run(['conflicts'], 'readonly', (s) => done(s('conflicts').getAll())) as Promise<
        SyncConflict[]
      >,
    putConflict: (c) =>
      run(['conflicts'], 'readwrite', async (s) => {
        await done(s('conflicts').put(c));
      }),
    removeConflict: (table: SyncTable, id) =>
      run(['conflicts'], 'readwrite', async (s) => {
        await done(s('conflicts').delete([table, id]));
      }),
    getMeta: <T>(key: string) =>
      run(['meta'], 'readonly', (s) => done(s('meta').get(key))) as Promise<T | undefined>,
    setMeta: (key, value) =>
      run(['meta'], 'readwrite', async (s) => {
        await done(s('meta').put(value, key));
      }),
    deleteMeta: (key) =>
      run(['meta'], 'readwrite', async (s) => {
        await done(s('meta').delete(key));
      }),
    metaKeys: async (prefix) =>
      (await run(['meta'], 'readonly', (s) => done(s('meta').getAllKeys()))).filter(
        (k): k is string => typeof k === 'string' && k.startsWith(prefix),
      ),
    getSecretRows: (table) =>
      run(['secret_rows'], 'readonly', (s) =>
        done(s('secret_rows').getAll(IDBKeyRange.bound([table], [table, []]))),
      ) as Promise<SecretRowRecord[]>,
    writeSecretRows: (table, put, removeIds) =>
      run(['secret_rows'], 'readwrite', async (s) => {
        const store = s('secret_rows');
        await Promise.all(removeIds.map((id) => done(store.delete([table, id]))));
        await Promise.all(put.map((r) => done(store.put(r))));
      }),
    getKeyWrap: async () =>
      ((await run(['key_wrap'], 'readonly', (s) => done(s('key_wrap').get(WRAP_KEY)))) as
        StoredKeyWrap | undefined) ?? null,
    setKeyWrap: (wrap) =>
      run(['key_wrap'], 'readwrite', async (s) => {
        await done(s('key_wrap').put(wrap, WRAP_KEY));
      }),
    getPieceItems: () =>
      run(['piece_items'], 'readonly', (s) => done(s('piece_items').getAll())) as Promise<
        PieceItem[]
      >,
    getPieces: () =>
      run(['pieces'], 'readonly', (s) => done(s('pieces').getAll())) as Promise<PieceRecord[]>,
    writePieces: (table, id, item, pieces) =>
      run(['pieces', 'piece_items'], 'readwrite', async (s) => {
        // arrays sort after numbers, so [table, id, []] closes the range over every chunk
        await done(s('pieces').delete(IDBKeyRange.bound([table, id], [table, id, []])));
        await Promise.all(pieces.map((p) => done(s('pieces').put(p))));
        if (item) await done(s('piece_items').put(item));
        else await done(s('piece_items').delete([table, id]));
      }),
    clearPieces: () =>
      run(['pieces', 'piece_items'], 'readwrite', async (s) => {
        await done(s('pieces').clear());
        await done(s('piece_items').clear());
      }),
    wipe: () =>
      run([...STORES], 'readwrite', async (s) => {
        await Promise.all(STORES.map((n) => done(s(n).clear())));
      }),
    close: () => db.close(),
  };
}
