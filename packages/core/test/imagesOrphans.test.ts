import { describe, expect, it } from 'vitest';
import { imagePath } from '../src/images/limits';
import { createImageStatuses } from '../src/images/status';
import { createUploads } from '../src/images/uploads';
import { bytes, fakeBlobs, fakeStorage, OWNER } from './imageFakes';
import { createHarness } from './syncFake';

const ID = '5d1c0e2a-7b3f-4c4d-9e8f-1a2b3c4d5e6f';

/** The upload queue on a real sync engine against the fake server. */
async function setup() {
  const h = createHarness();
  await h.engine.pull();
  const blobs = fakeBlobs();
  const files = fakeStorage();
  const up = createUploads({
    blobs,
    storage: files.storage,
    engine: h.engine,
    ownerId: async () => OWNER,
    statuses: createImageStatuses(),
    backoff: [1],
  });
  await up.start();
  return { ...h, blobs, files, up };
}

const image = (noteId: string) => ({
  id: ID,
  parent: { kind: 'note' as const, id: noteId },
  width: 1,
  height: 1,
  originalName: null,
  display: bytes(4),
  original: bytes(8, 'image/png'),
});

describe('images whose row never lands', () => {
  it('an unsent note deleted after its image was queued: the refused row takes its files', async () => {
    const s = await setup();
    s.engine.setOffline(true);
    const note = await s.engine.create('notes', { body: 'n', title: 'n' });
    await s.up.add(image(note.id));
    s.engine.setOffline(false);
    // files go up and the row is queued behind the unsent note
    s.up.kick();
    await s.up.idle();
    expect(s.files.files.size).toBe(2);
    expect((await s.engine.row('images', ID))?.pending).toBe(true);

    // the note is deleted before its create went: the create is cancelled, the image row is
    // refused with 23503 and dropped
    await s.engine.remove('notes', note.id);
    await s.engine.syncNow();
    expect(s.server.log).toContain('insert');
    expect(s.server.rows.images.size).toBe(0);
    expect(await s.engine.row('images', ID)).toBeNull();

    s.up.kick();
    await s.up.idle();
    expect(s.files.files.size).toBe(0);
    expect(s.files.log).toContain(
      `rm ${imagePath(OWNER, ID, 'original', 'image/png')},${imagePath(OWNER, ID, 'display', 'image/webp')}`,
    );
    expect(await s.blobs.listPending()).toEqual([]);
    expect(s.blobs.files.size).toBe(0);
  });

  it('a parent deleted for good elsewhere: refused (23503), files removed', async () => {
    const s = await setup();
    s.server.seed('notes', { id: 'n9', body: 'x' });
    await s.engine.pull();
    s.engine.setOffline(true);
    await s.up.add(image('n9'));
    s.server.rows.notes.delete('n9');
    s.engine.setOffline(false);
    s.up.kick();
    await s.up.idle();
    await s.engine.syncNow();
    s.up.kick();
    await s.up.idle();
    expect(s.server.rows.images.size).toBe(0);
    expect(s.files.files.size).toBe(0);
    expect(await s.blobs.listPending()).toEqual([]);
  });

  it('a landed row keeps its files and lets go of the record', async () => {
    const s = await setup();
    s.server.seed('notes', { id: 'n9', body: 'x' });
    await s.engine.pull();
    await s.up.add(image('n9'));
    await s.up.idle();
    await s.engine.syncNow();
    s.up.kick();
    await s.up.idle();
    expect(s.server.rows.images.size).toBe(1);
    expect(s.files.files.size).toBe(2);
    expect(await s.blobs.listPending()).toEqual([]);
  });
});
