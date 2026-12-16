import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDownloads } from '../src/images/downloads';
import { sweepGoneImages } from '../src/images/gone';
import { openIdbImageBlobs } from '../src/images/idbBlobs';
import { imagePath } from '../src/images/limits';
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
    const n = await sweepGoneImages({
      ownerId: async () => OWNER,
      listGone: async () => left,
      storage: store.storage,
      deleteRows: async (ids) => {
        deleted.push(...ids);
        left = [];
      },
    });
    expect(n).toBe(1);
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
