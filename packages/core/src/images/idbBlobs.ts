import { done, openDb } from '../sync/idbOpen';
import type { ImageBlobStore, ImageBytes, PendingImage } from './blobStore';
import type { ImageKind } from './limits';

interface BlobRecord extends ImageBytes {
  id: string;
  kind: ImageKind;
}

/** Image files in the device's IndexedDB database, next to the sync copy (one wipe takes both). */
export async function openIdbImageBlobs(name = 'cache-local'): Promise<ImageBlobStore> {
  const db = await openDb(name);
  db.onversionchange = () => db.close();

  const run = <T>(
    stores: ('image_blobs' | 'image_pending')[],
    mode: IDBTransactionMode,
    fn: (get: (s: 'image_blobs' | 'image_pending') => IDBObjectStore) => Promise<T>,
  ): Promise<T> =>
    new Promise<T>((resolve, reject) => {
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

  return {
    put: (id, kind, { bytes, mime }) =>
      run(['image_blobs'], 'readwrite', async (s) => {
        await done(s('image_blobs').put({ id, kind, bytes, mime } satisfies BlobRecord));
      }),
    async get(id, kind) {
      const r = (await run(['image_blobs'], 'readonly', (s) =>
        done(s('image_blobs').get([id, kind])),
      )) as BlobRecord | undefined;
      return r ? { bytes: r.bytes, mime: r.mime } : null;
    },
    has: async (id, kind) =>
      (await run(['image_blobs'], 'readonly', (s) =>
        done(s('image_blobs').getKey([id, kind])),
      )) !== undefined,
    async ids(kind) {
      const keys = await run(['image_blobs'], 'readonly', (s) =>
        done(s('image_blobs').getAllKeys()),
      );
      return (keys as [string, ImageKind][]).filter((k) => k[1] === kind).map((k) => k[0]);
    },
    delete: (id) =>
      run(['image_blobs', 'image_pending'], 'readwrite', async (s) => {
        await done(s('image_blobs').delete(IDBKeyRange.bound([id], [id, []])));
        await done(s('image_pending').delete(id));
      }),
    deleteKind: (id, kind) =>
      run(['image_blobs'], 'readwrite', async (s) => {
        await done(s('image_blobs').delete([id, kind]));
      }),
    putPending: (p) =>
      run(['image_pending'], 'readwrite', async (s) => {
        await done(s('image_pending').put(p));
      }),
    listPending: () =>
      run(['image_pending'], 'readonly', (s) => done(s('image_pending').getAll())) as Promise<
        PendingImage[]
      >,
    deletePending: (id) =>
      run(['image_pending'], 'readwrite', async (s) => {
        await done(s('image_pending').delete(id));
      }),
  };
}
