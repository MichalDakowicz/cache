import { describe, expect, it } from 'vitest';
import { createDownloads } from '../src/images/downloads';
import { imagePath } from '../src/images/limits';
import { createUploads } from '../src/images/uploads';
import { bytes, OWNER, parts } from './imageFakes';

const row = (id: string) => ({
  id,
  updated_at: 'u',
  mime: 'image/webp',
  original_mime: 'image/png',
  gone_at: null,
});

describe('image work across a sign-out', () => {
  it('a display download that comes back after the stop writes no file', async () => {
    const { p, blobs, store, eng } = parts();
    store.files.set(imagePath(OWNER, 'a', 'display', 'image/webp'), new Uint8Array(3));
    eng.seed(row('a'));
    let release = () => undefined as void;
    const late = new Promise<void>((r) => (release = r));
    const down = createDownloads(
      {
        ...p,
        storage: {
          ...p.storage,
          download: async (path) => {
            await late;
            return p.storage.download(path);
          },
        },
      },
      () => false,
    );
    await down.start();
    await new Promise((r) => setTimeout(r, 5));
    // signed out while the download was on its way, and the files were wiped
    down.stop();
    release();
    await down.idle();
    expect(await blobs.ids('display')).toEqual([]);
  });

  it('a picture added after the stop is refused, and idle waits for one being written', async () => {
    const { p, blobs } = parts();
    const up = createUploads(p);
    await up.start();
    const img = {
      id: 'b',
      parent: { kind: 'note' as const, id: 'n1' },
      width: 1,
      height: 1,
      originalName: null,
      display: bytes(2),
      original: bytes(3, 'image/png'),
    };
    const writing = up.add(img).catch((e: unknown) => e);
    up.stop();
    await up.idle();
    expect(await writing).toBeInstanceOf(Error);
    expect(await blobs.listPending()).toEqual([]);
    await expect(up.add({ ...img, id: 'c' })).rejects.toThrow();
    expect(await blobs.ids('display')).toEqual([]);
  });
});
