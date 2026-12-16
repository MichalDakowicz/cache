import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  checkImageInput,
  HEIC_MIMES,
  IMAGE_INPUT_MIMES,
  imagePath,
  MAX_INPUT_BYTES,
} from '../src/images/limits';
import { createUploads, MAX_UPLOAD_ATTEMPTS } from '../src/images/uploads';
import { ApiError } from '../src/request';
import { bytes, OWNER, parts } from './imageFakes';

const ID = '0b7f6c1e-2a3d-4e5f-8a9b-0c1d2e3f4a5b';
const newImage = () => ({
  id: ID,
  parent: { kind: 'note' as const, id: 'n1' },
  width: 640,
  height: 480,
  originalName: 'cat.png',
  display: bytes(10),
  original: bytes(30, 'image/png'),
});
const settle = () => new Promise((r) => setTimeout(r, 5));

describe('limits', () => {
  it('checks what can be added', () => {
    expect(checkImageInput('image/png', 10)).toBe('ok');
    expect(checkImageInput('IMAGE/JPEG', MAX_INPUT_BYTES)).toBe('ok');
    expect(checkImageInput('image/jpeg', MAX_INPUT_BYTES + 1)).toBe('too-big');
    expect(checkImageInput('image/heic', 10)).toBe('unsupported');
    expect(checkImageInput('image/heic', 10, true)).toBe('ok');
    expect(checkImageInput('image/svg+xml', 10)).toBe('unsupported');
    expect(checkImageInput('video/mp4', 10)).toBe('unsupported');
  });

  it('takes exactly the types the bucket allows (never svg)', () => {
    const sql = readFileSync(
      new URL('../../../supabase/migrations/20261216100000_images.sql', import.meta.url),
      'utf8',
    );
    const list = /allowed_mime_types\)\s*values\s*\([^[]*array\[([^\]]*)\]/.exec(sql)?.[1] ?? '';
    const bucket = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(bucket).toEqual([...IMAGE_INPUT_MIMES, ...HEIC_MIMES]);
  });

  it('builds paths under the owner folder', () => {
    expect(imagePath('u', 'i', 'display', 'image/webp')).toBe('u/i/display.webp');
    expect(imagePath('u', 'i', 'original', 'image/jpeg')).toBe('u/i/original.jpg');
  });
});

describe('upload queue', () => {
  it('stores locally, then sends original, display and row, and keeps only the display copy', async () => {
    const { p, blobs, store, eng } = parts();
    const up = createUploads(p);
    await up.start();
    await up.add(newImage());
    await up.idle();
    expect(store.log).toEqual([
      `up ${imagePath(OWNER, ID, 'original', 'image/png')}`,
      `up ${imagePath(OWNER, ID, 'display', 'image/webp')}`,
    ]);
    expect(eng.rows.get(ID)).toMatchObject({
      note_id: 'n1',
      doc_id: null,
      mime: 'image/webp',
      bytes: 10,
      original_mime: 'image/png',
      original_bytes: 30,
      original_name: 'cat.png',
    });
    expect((await blobs.listPending()).map((x) => x.sent)).toEqual([true]);
    expect(await blobs.has(ID, 'original')).toBe(false);
    expect(await blobs.has(ID, 'display')).toBe(true);
    expect(p.statuses.get(ID)).toBe('ready');

    // the server took the row: the record is done with, the files stay
    eng.rows.set(ID, { ...eng.rows.get(ID)!, pending: false });
    up.kick();
    await up.idle();
    expect(await blobs.listPending()).toEqual([]);
    expect(store.files.size).toBe(2);
  });

  it('drops an image whose parent was deleted before it went, files and all', async () => {
    const { p, blobs, store, eng } = parts();
    eng.state.offline = true;
    const up = createUploads(p);
    await up.start();
    await up.add(newImage());
    // the unsent note was deleted: its create never reaches the server
    eng.parents.delete('n1');
    eng.state.offline = false;
    up.kick();
    await up.idle();
    expect(store.log).toEqual([
      `rm ${imagePath(OWNER, ID, 'original', 'image/png')},${imagePath(OWNER, ID, 'display', 'image/webp')}`,
    ]);
    expect(eng.rows.has(ID)).toBe(false);
    expect(await blobs.listPending()).toEqual([]);
    expect(blobs.files.size).toBe(0);
    expect(p.statuses.get(ID)).toBe('missing');
  });

  it('removes the uploaded files when the server refuses the row for good (23503)', async () => {
    const { p, blobs, store, eng } = parts();
    const up = createUploads(p);
    await up.start();
    await up.add(newImage());
    await up.idle();
    expect(store.files.size).toBe(2);
    // the push dropped the refused create and the pull did not bring the row back
    eng.rows.delete(ID);
    up.stop();
    // even after a restart: the record says what to remove
    const after = createUploads(p);
    await after.start();
    await after.idle();
    expect(store.files.size).toBe(0);
    expect(await blobs.listPending()).toEqual([]);
    expect(blobs.files.size).toBe(0);
  });

  it('never removes files before a full pull says the row is not there', async () => {
    const { p, store, eng } = parts();
    const up = createUploads(p);
    await up.start();
    await up.add(newImage());
    await up.idle();
    eng.rows.delete(ID);
    eng.state.pulledOnce = false;
    up.kick();
    await up.idle();
    expect(store.files.size).toBe(2);
  });

  it('waits offline without counting tries, and goes once the engine is back', async () => {
    const { p, store, eng } = parts();
    eng.state.offline = true;
    const up = createUploads(p);
    await up.start();
    await up.add(newImage());
    await up.idle();
    expect(store.log).toEqual([]);
    expect(p.statuses.get(ID)).toBe('local');

    eng.state.offline = false;
    store.failWith(() => new TypeError('fetch failed'));
    up.kick();
    await up.idle();
    expect(p.statuses.get(ID)).toBe('local');

    store.failWith(null);
    up.kick();
    await up.idle();
    expect(p.statuses.get(ID)).toBe('ready');
  });

  it('survives a restart: the pending record picks up where it stopped', async () => {
    const first = parts();
    first.eng.state.offline = true;
    const before = createUploads(first.p);
    await before.start();
    await before.add(newImage());
    before.stop();
    first.eng.state.offline = false;
    const after = createUploads(first.p);
    await after.start();
    await after.idle();
    expect(first.eng.rows.has(ID)).toBe(true);
  });

  it('fails after several refusals and starts again on retry', async () => {
    const { p, store, eng } = parts();
    store.failWith(() => new ApiError('nope', 500, ''));
    const up = createUploads(p);
    await up.start();
    await up.add(newImage());
    // timers are coarse on some machines: wait for the tries rather than a fixed time
    for (let i = 0; i < MAX_UPLOAD_ATTEMPTS * 20 && p.statuses.get(ID) !== 'failed'; i++) {
      await settle();
      await up.idle();
    }
    expect(p.statuses.get(ID)).toBe('failed');
    expect(eng.rows.has(ID)).toBe(false);

    store.failWith(null);
    up.retry(ID);
    await up.idle();
    expect(p.statuses.get(ID)).toBe('ready');
    up.stop();
  });
});
