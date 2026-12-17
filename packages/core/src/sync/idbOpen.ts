// The one IndexedDB database of this device: the sync copy (idbStore.ts) and image files
// (images/idbBlobs.ts) share it, so a sign-out wipe or delete takes both.

export const STORES = [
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
  'images',
  'image_blobs',
  'image_pending',
] as const;
export type StoreName = (typeof STORES)[number];
const OPEN_TIMEOUT_MS = 3000;

export const done = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('IndexedDB request failed'));
  });

export function openDb(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const timer = setTimeout(
      () => reject(new Error('The local database is blocked by another tab')),
      OPEN_TIMEOUT_MS,
    );
    const req = indexedDB.open(name, 6);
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
      if (event.oldVersion < 6) {
        // Version 5 had two builds before this one: one with the image stores, one with folders.
        const add = (store: StoreName, keyPath: string | string[]) => {
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath });
        };
        // rows saved before this have no folder_id: they are at the top of their workspace
        add('folders', 'id');
        add('images', 'id');
        add('image_blobs', ['id', 'kind']);
        add('image_pending', 'id');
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
