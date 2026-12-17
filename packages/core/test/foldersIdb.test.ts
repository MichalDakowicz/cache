import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openIdbStore } from '../src/sync/idbStore';

const done = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** A database exactly as version 4 left it: a note without folder_id and a queued edit. */
async function versionFour(name: string): Promise<void> {
  const req = indexedDB.open(name, 4);
  req.onupgradeneeded = () => {
    const db = req.result;
    db.createObjectStore('notes', { keyPath: 'id' });
    db.createObjectStore('docs', { keyPath: 'id' });
    db.createObjectStore('queue', { keyPath: 'seq', autoIncrement: true });
    db.createObjectStore('conflicts', { keyPath: ['table', 'id'] });
    db.createObjectStore('meta');
    db.createObjectStore('secret_rows', { keyPath: ['table', 'id'] });
    db.createObjectStore('key_wrap');
    db.createObjectStore('pieces', { keyPath: ['table', 'id', 'chunk'] });
    db.createObjectStore('piece_items', { keyPath: ['table', 'id'] });
    db.createObjectStore('workspaces', { keyPath: 'id' });
  };
  const db = await done(req);
  const tx = db.transaction(['notes', 'queue'], 'readwrite');
  tx.objectStore('notes').put({
    id: 'n1',
    updated_at: 'u1',
    body: 'before folders',
    workspace_id: 'w0',
  });
  tx.objectStore('queue').add({
    kind: 'update',
    table: 'notes',
    id: 'n1',
    patch: { pinned: true },
    baseUpdatedAt: 'u1',
    baseBody: null,
    at: 'now',
  });
  await new Promise<void>((resolve) => {
    tx.oncomplete = () => resolve();
  });
  db.close();
}

describe('IndexedDB upgrade from version 4', () => {
  it('keeps the notes and the queue and adds an empty folders store', async () => {
    await versionFour('cache-folders-upgrade');
    const store = await openIdbStore('cache-folders-upgrade');
    expect(await store.getRow('notes', 'n1')).toMatchObject({ body: 'before folders' });
    expect(await store.getRow('notes', 'n1')).not.toHaveProperty('folder_id');
    expect(await store.getQueue()).toHaveLength(1);
    expect(await store.getRows('folders')).toEqual([]);

    await store.replaceRows('folders', [{ id: 'f1', updated_at: 'u', name: 'Maths' }]);
    store.close?.();
    const again = await openIdbStore('cache-folders-upgrade');
    expect((await again.getRows('folders')).map((r) => r.id)).toEqual(['f1']);
    await again.wipe();
    expect(await again.getRows('folders')).toEqual([]);
    again.close?.();
  });
});
