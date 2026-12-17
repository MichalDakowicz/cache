import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openIdbImageBlobs } from '../src/images/idbBlobs';
import { openIdbStore } from '../src/sync/idbStore';

const done = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** A database as version 4 left it, with a note and a queued edit; `extra` adds what a later build had. */
async function older(
  name: string,
  version = 4,
  extra: (db: IDBDatabase) => void = () => undefined,
): Promise<void> {
  const req = indexedDB.open(name, version);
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
    extra(db);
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

describe('IndexedDB upgrade from the two version 5 builds', () => {
  it('the images build: keeps notes, queue and image files, and adds folders', async () => {
    const name = 'cache-v5-images';
    await older(name, 5, (db) => {
      db.createObjectStore('images', { keyPath: 'id' }).put({ id: 'i1', updated_at: 'u' });
      const blobs = db.createObjectStore('image_blobs', { keyPath: ['id', 'kind'] });
      blobs.put({ id: 'i1', kind: 'display', bytes: new Uint8Array(3), mime: 'image/webp' });
      db.createObjectStore('image_pending', { keyPath: 'id' });
    });
    const store = await openIdbStore(name);
    expect(await store.getRow('notes', 'n1')).toMatchObject({ body: 'before folders' });
    expect(await store.getQueue()).toHaveLength(1);
    expect((await store.getRows('images')).map((r) => r.id)).toEqual(['i1']);
    expect(await store.getRows('folders')).toEqual([]);
    const blobs = await openIdbImageBlobs(name);
    expect(await blobs.ids('display')).toEqual(['i1']);
    store.close?.();
  });

  it('the folders build: keeps notes, queue and folders, and adds the image stores', async () => {
    const name = 'cache-v5-folders';
    await older(name, 5, (db) => {
      db.createObjectStore('folders', { keyPath: 'id' }).put({ id: 'f1', updated_at: 'u' });
    });
    const store = await openIdbStore(name);
    expect(await store.getRow('notes', 'n1')).toMatchObject({ body: 'before folders' });
    expect(await store.getQueue()).toHaveLength(1);
    expect((await store.getRows('folders')).map((r) => r.id)).toEqual(['f1']);
    expect(await store.getRows('images')).toEqual([]);
    const blobs = await openIdbImageBlobs(name);
    expect(await blobs.ids('display')).toEqual([]);
    expect(await blobs.listPending()).toEqual([]);
    store.close?.();
  });
});

describe('IndexedDB upgrade from version 4', () => {
  it('keeps the notes and the queue and adds empty folder and image stores', async () => {
    await older('cache-folders-upgrade');
    const store = await openIdbStore('cache-folders-upgrade');
    expect(await store.getRow('notes', 'n1')).toMatchObject({ body: 'before folders' });
    expect(await store.getRow('notes', 'n1')).not.toHaveProperty('folder_id');
    expect(await store.getQueue()).toHaveLength(1);
    expect(await store.getRows('folders')).toEqual([]);
    expect(await store.getRows('images')).toEqual([]);

    await store.replaceRows('folders', [{ id: 'f1', updated_at: 'u', name: 'Maths' }]);
    store.close?.();
    const again = await openIdbStore('cache-folders-upgrade');
    expect((await again.getRows('folders')).map((r) => r.id)).toEqual(['f1']);
    await again.wipe();
    expect(await again.getRows('folders')).toEqual([]);
    again.close?.();
  });
});
