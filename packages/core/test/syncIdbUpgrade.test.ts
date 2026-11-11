import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openIdbStore } from '../src/sync/idbStore';

const done = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** A database exactly as version 1 of the app left it, with a queued edit and a note. */
async function versionOne(name: string): Promise<void> {
  const req = indexedDB.open(name, 1);
  req.onupgradeneeded = () => {
    const db = req.result;
    db.createObjectStore('notes', { keyPath: 'id' });
    db.createObjectStore('docs', { keyPath: 'id' });
    db.createObjectStore('queue', { keyPath: 'seq', autoIncrement: true });
    db.createObjectStore('conflicts', { keyPath: ['table', 'id'] });
    db.createObjectStore('meta');
  };
  const db = await done(req);
  const tx = db.transaction(['notes', 'queue', 'meta'], 'readwrite');
  tx.objectStore('notes').put({ id: 'n1', updated_at: 'u1', body: 'kept' });
  tx.objectStore('queue').add({
    kind: 'update',
    table: 'notes',
    id: 'n1',
    patch: { body: 'typed offline' },
    baseUpdatedAt: 'u1',
    baseBody: 'kept',
    at: 'now',
  });
  tx.objectStore('meta').put('https://cache.test', 'server');
  await new Promise<void>((resolve) => {
    tx.oncomplete = () => resolve();
  });
  db.close();
}

const row = (table: 'vault_items' | 'env_files') => ({
  table,
  id: 'v1',
  ciphertext: '\\x00',
  nonce: '\\x01',
  created_at: 't',
});

describe('IndexedDB upgrade from version 1', () => {
  it('keeps notes, the queued edit and meta, and adds the secret stores', async () => {
    await versionOne('cache-upgrade');
    const store = await openIdbStore('cache-upgrade');

    expect(await store.getRow('notes', 'n1')).toMatchObject({ body: 'kept' });
    const queue = await store.getQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ seq: 1, patch: { body: 'typed offline' } });
    expect(await store.getMeta('server')).toBe('https://cache.test');
    // the queue keeps numbering where it was
    const next = await store.enqueue({
      kind: 'update',
      table: 'notes',
      id: 'n2',
      patch: { body: 'b' },
      baseUpdatedAt: 'u1',
      baseBody: null,
      at: 'now',
    });
    expect(next.seq).toBe(2);

    expect(await store.getKeyWrap()).toBeNull();
    expect(await store.getSecretRows('vault_items')).toEqual([]);
    await store.writeSecretRows('vault_items', [row('vault_items')], []);
    await store.writeSecretRows('env_files', [row('env_files')], []);
    expect((await store.getSecretRows('vault_items')).map((r) => r.id)).toEqual(['v1']);
    expect((await store.getSecretRows('env_files')).map((r) => r.id)).toEqual(['v1']);
    store.close?.();

    const again = await openIdbStore('cache-upgrade');
    expect(await again.getQueue()).toHaveLength(2);
    expect(await again.getSecretRows('vault_items')).toHaveLength(1);
    again.close?.();
  });
});
