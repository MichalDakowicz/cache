import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDownloads } from '../src/images/downloads';
import { sweepGoneImages } from '../src/images/gone';
import { openIdbImageBlobs } from '../src/images/idbBlobs';
import { imagePath } from '../src/images/limits';
import { ApiError } from '../src/request';
import { openIdbStore } from '../src/sync/idbStore';
import { bytes, fakeStorage, OWNER, parts } from './imageFakes';

const row = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  updated_at: 'u',
  mime: 'image/webp',
  original_mime: 'image/png',
  gone_at: null,
  ...extra,
});

describe('display downloads', () => {
  it('fetches live rows without a file, never gone or queued ones', async () => {
    const { p, blobs, store, eng } = parts();
    for (const id of ['a', 'b', 'c'])
      store.files.set(imagePath(OWNER, id, 'display', 'image/webp'), new Uint8Array(3));
    eng.seed(row('a'));
    eng.seed(row('b'));
    eng.seed(row('c'));
    eng.seed(row('gone', { gone_at: 'g' }));
    await eng.engine.create('images', { mime: 'image/webp' }, 'queued');
    const down = createDownloads(p, () => false);
    await down.start();
    await down.idle();
    expect((await blobs.ids('display')).sort()).toEqual(['a', 'b', 'c']);
    expect(store.log.filter((l) => l.includes('gone') || l.includes('queued'))).toEqual([]);
    expect(p.statuses.get('a')).toBe('ready');
  });

  it('does nothing offline, and lets go of files whose image is gone', async () => {
    const { p, blobs, store, eng } = parts();
    eng.state.offline = true;
    eng.seed(row('a'));
    await blobs.put('old', 'display', bytes(1));
    await blobs.put('mine', 'display', bytes(1));
    const down = createDownloads(p, (id) => id === 'mine');
    await down.start();
    await down.idle();
    expect(store.log).toEqual([]);
    expect(await blobs.ids('display')).toEqual(['mine']);
  });

  it('keeps the file of an upload that ends while the rows are read', async () => {
    const { p, blobs, eng } = parts();
    await blobs.put('up', 'display', bytes(1));
    let uploading = true;
    const rows = eng.engine.rows;
    const down = createDownloads(
      {
        ...p,
        engine: {
          ...eng.engine,
          async rows() {
            const read = await rows();
            // the upload queues its row and lets go right after the copy was read
            eng.seed(row('up'));
            uploading = false;
            return read;
          },
        },
      },
      (id) => id === 'up' && uploading,
    );
    await down.start();
    await down.idle();
    expect(await blobs.ids('display')).toEqual(['up']);
  });

  it('asks again after server trouble, never after "no such file"', async () => {
    const { p, blobs, store, eng } = parts();
    eng.seed(row('a'));
    eng.seed(row('b'));
    store.failWith(() => new ApiError('unavailable', 503, ''));
    const down = createDownloads(p, () => false);
    await down.start();
    await down.idle();
    store.failWith(null);
    store.files.set(imagePath(OWNER, 'a', 'display', 'image/webp'), new Uint8Array(3));
    down.kick();
    await down.idle();
    expect(await blobs.ids('display')).toEqual(['a']);
    // b is not on the server: refused for this session
    store.files.set(imagePath(OWNER, 'b', 'display', 'image/webp'), new Uint8Array(3));
    store.log.length = 0;
    down.kick();
    await down.idle();
    expect(store.log).toEqual([]);
    expect(await blobs.ids('display')).toEqual(['a']);
  });

  it.each([
    ['an expired token (400)', new ApiError('invalid JWT: token is expired', 400, ''), true],
    ['a not_found body (400)', new ApiError('Object not found', 400, 'not_found'), false],
    ['a 404', new ApiError('gone', 404, ''), false],
  ])('%s: asked again only when it is not "no such file"', async (_, error, retried) => {
    const { p, store, eng } = parts();
    eng.seed(row('a'));
    store.failWith(() => error);
    const down = createDownloads(p, () => false);
    await down.start();
    await down.idle();
    store.failWith(null);
    store.log.length = 0;
    down.kick();
    await down.idle();
    expect(store.log.length > 0).toBe(retried);
  });

  it('keeps every file until a full pull has happened', async () => {
    const { p, blobs, eng } = parts();
    eng.state.pulledOnce = false;
    eng.state.offline = true;
    await blobs.put('old', 'display', bytes(1));
    const down = createDownloads(p, () => false);
    await down.start();
    await down.idle();
    expect(await blobs.ids('display')).toEqual(['old']);
  });
});

describe('gone sweep', () => {
  it('removes the files, then the rows', async () => {
    const store = fakeStorage();
    let left = [{ id: 'g1', mime: 'image/webp', original_mime: 'image/jpeg' }];
    const deleted: string[] = [];
    const asked: string[] = [];
    const n = await sweepGoneImages(
      {
        ownerId: async () => OWNER,
        listGone: async (before) => {
          asked.push(before);
          return left;
        },
        storage: store.storage,
        deleteRows: async (ids) => {
          deleted.push(...ids);
          left = [];
        },
      },
      new Date('2026-12-16T12:00:00Z'),
    );
    expect(n).toBe(1);
    // only rows gone for more than the grace: a recreated note can still bring one back
    expect(asked[0]).toBe('2026-12-08T12:00:00.000Z');
    expect(store.log).toEqual([`rm ${OWNER}/g1/display.webp,${OWNER}/g1/original.jpg`]);
    expect(deleted).toEqual(['g1']);
  });

  it('stops when a row will not go', async () => {
    const stuck = [{ id: 'g1', mime: 'image/webp', original_mime: 'image/png' }];
    const n = await sweepGoneImages({
      ownerId: async () => OWNER,
      listGone: async () => stuck,
      storage: fakeStorage().storage,
      deleteRows: async () => undefined,
    });
    expect(n).toBe(1);
  });
});

describe('IndexedDB image files', () => {
  it('keeps files and pending records, and goes with the sync copy wipe', async () => {
    const blobs = await openIdbImageBlobs('cache-images-blobs');
    await blobs.put('i1', 'display', bytes(4));
    await blobs.put('i1', 'original', bytes(8, 'image/png'));
    await blobs.put('i2', 'display', bytes(2));
    await blobs.putPending({
      id: 'i1',
      parent: { kind: 'doc', id: 'd1' },
      mime: 'image/webp',
      width: null,
      height: null,
      bytes: 4,
      originalMime: 'image/png',
      originalBytes: 8,
      originalName: null,
    });
    expect((await blobs.get('i1', 'original'))?.bytes.byteLength).toBe(8);
    expect((await blobs.ids('display')).sort()).toEqual(['i1', 'i2']);
    expect(await blobs.listPending()).toHaveLength(1);
    await blobs.deleteKind('i1', 'original');
    expect(await blobs.has('i1', 'original')).toBe(false);
    await blobs.delete('i1');
    expect(await blobs.ids('display')).toEqual(['i2']);
    expect(await blobs.listPending()).toEqual([]);

    const store = await openIdbStore('cache-images-blobs');
    await store.wipe();
    expect(await blobs.ids('display')).toEqual([]);
    store.close?.();
  });
});

describe('IndexedDB upgrade from version 4', () => {
  it('adds the image stores and keeps what version 4 held', async () => {
    const name = 'cache-upgrade-v4';
    await new Promise<void>((resolve, reject) => {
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
        const tx = req.transaction as IDBTransaction;
        tx.objectStore('notes').put({ id: 'n1', updated_at: 'u', body: 'kept' });
        tx.objectStore('queue').put({ kind: 'update', table: 'notes', id: 'n1', patch: {} });
        tx.objectStore('meta').put(true, 'pulledOnce');
      };
      req.onsuccess = () => {
        req.result.close();
        resolve();
      };
      req.onerror = () => reject(req.error);
    });

    const store = await openIdbStore(name);
    expect(await store.getRows('notes')).toEqual([{ id: 'n1', updated_at: 'u', body: 'kept' }]);
    expect(await store.getQueue()).toHaveLength(1);
    expect(await store.getMeta('pulledOnce')).toBe(true);
    expect(await store.getRows('images')).toEqual([]);
    const blobs = await openIdbImageBlobs(name);
    await blobs.put('i1', 'display', bytes(2));
    expect(await blobs.ids('display')).toEqual(['i1']);
    store.close?.();
  });
});
