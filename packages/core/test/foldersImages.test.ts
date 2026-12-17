import { describe, expect, it } from 'vitest';
import { createFolderWork } from '../src/folders';
import { coalesce } from '../src/sync/coalesce';
import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { nextRun } from '../src/sync/pushBatch';
import { createFakeServer, permanentError } from './syncFake';
import type { QueuedOp } from '../src/sync/types';

const op = (o: Partial<QueuedOp> & Pick<QueuedOp, 'seq' | 'table' | 'id'>): QueuedOp => ({
  kind: 'create',
  patch: {},
  baseUpdatedAt: null,
  baseBody: null,
  at: 't',
  ...o,
});

function setup() {
  const store = createMemoryStore();
  const server = createFakeServer();
  server.seed('workspaces', { id: 'main', name: 'Main', is_main: true });
  const engine = createSyncEngine({ store, remote: server.remote });
  return { store, server, engine, folders: createFolderWork(async () => engine) };
}

describe('images next to folders in the queue', () => {
  it('lands folder, note and image in that order, however they were queued', async () => {
    const { store, server, engine } = setup();
    await engine.pull();
    await engine.create('images', { note_id: 'n1', mime: 'image/webp' }, 'i1');
    await engine.create('notes', { body: 'x', workspace_id: 'main', folder_id: 'f1' }, 'n1');
    await engine.create('folders', { workspace_id: 'main', parent_id: null, name: 'Maths' }, 'f1');
    await engine.syncNow();
    expect(await store.getQueue()).toEqual([]);
    expect(server.get('notes', 'n1')).toMatchObject({ folder_id: 'f1' });
    expect(server.get('images', 'i1')).toMatchObject({ note_id: 'n1' });
  });

  it('an image is not held by folder writes that cannot go out', () => {
    const queue = [
      op({ seq: 1, table: 'folders', id: 'f1', kind: 'update', patch: { parent_id: 'f2' } }),
      op({ seq: 2, table: 'folders', id: 'f2', kind: 'update', patch: { deleted_at: 't' } }),
      op({ seq: 3, table: 'images', id: 'i1', patch: { note_id: 'n1' } }),
    ];
    const folders = ['f1', 'f2'].map((id) => ({ id, updated_at: 'u', parent_id: null }));
    const run = nextRun(queue, new Set(['folders:f1']), new Set(), true, folders);
    expect(run.map((o) => o.id)).toEqual(['i1']);
  });

  it('an image queued in between does not stop a note edit from folding', () => {
    const queue = [
      op({ seq: 1, table: 'notes', id: 'n1', patch: { body: 'a', folder_id: 'f1' } }),
      op({ seq: 2, table: 'images', id: 'i1', patch: { note_id: 'n1' } }),
    ];
    const move = op({
      seq: 0,
      table: 'notes',
      id: 'n1',
      kind: 'update',
      patch: { folder_id: 'f2' },
    });
    expect(coalesce(queue, move).replace?.patch).toMatchObject({ body: 'a', folder_id: 'f2' });
  });

  it('a folder the server refuses still lets its note and the image on it land', async () => {
    const { server, engine, store } = setup();
    await engine.pull();
    server.state.refuse.add('f1');
    await engine.create('folders', { workspace_id: 'main', parent_id: null, name: 'Maths' }, 'f1');
    await engine.create('notes', { body: 'x', workspace_id: 'main', folder_id: 'f1' }, 'n1');
    await engine.create('images', { note_id: 'n1', mime: 'image/webp' }, 'i1');
    await engine.syncNow();
    expect(await store.getQueue()).toEqual([]);
    expect(server.get('notes', 'n1')).toMatchObject({ folder_id: null });
    expect(server.get('images', 'i1')).not.toBeNull();
  });

  it('a refused image row is dropped without moving anything else', async () => {
    const { server, engine, store } = setup();
    server.seed('notes', { id: 'n1', body: 'x', workspace_id: 'main' });
    await engine.pull();
    await engine.create('images', { note_id: 'n1', mime: 'image/webp' }, 'i1');
    server.failNext(permanentError());
    await engine.syncNow();
    expect(await store.getQueue()).toEqual([]);
    expect(await engine.rows('images')).toEqual([]);
    expect(await engine.row('notes', 'n1')).toMatchObject({ body: 'x' });
  });
});

describe('images of notes in a folder that is deleted', () => {
  it('stay as they are while the notes go to the trash, before and after the push', async () => {
    const { server, engine, folders } = setup();
    server.seed('folders', { id: 'f1', parent_id: null, workspace_id: 'main', name: 'Maths' });
    server.seed('notes', { id: 'n1', body: 'x', workspace_id: 'main', folder_id: 'f1' });
    server.seed('images', { id: 'i1', note_id: 'n1', gone_at: null });
    await engine.pull();
    const [before] = await engine.rows('images');
    await folders.remove('f1', 'trash');
    expect((await engine.row('notes', 'n1'))?.trashed_at).not.toBeNull();
    expect(await engine.rows('images')).toEqual([before]);
    await engine.syncNow();
    expect((await engine.row('notes', 'n1'))?.trashed_at).not.toBeNull();
    expect(await engine.rows('images')).toEqual([before]);
  });

  it('a queued image never takes a place of its own', async () => {
    const { server, engine, folders } = setup();
    server.seed('folders', { id: 'f1', parent_id: null, workspace_id: 'main', name: 'Maths' });
    await engine.pull();
    await folders.remove('f1', 'move');
    await engine.create('images', { note_id: 'n1', mime: 'image/webp' }, 'i1');
    const [row] = await engine.rows('images');
    expect(row).not.toHaveProperty('workspace_id');
    expect(row).not.toHaveProperty('folder_id');
  });
});
