import { describe, expect, it } from 'vitest';
import { createFolderWork, parseFolder, settleFolderRow } from '../src/folders';
import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { createFakeServer } from './syncFake';

const MAIN = { id: 'main', is_main: true, name: 'Main', position: 0 };

function setup() {
  const store = createMemoryStore();
  const server = createFakeServer();
  let tick = 0;
  const engine = createSyncEngine({
    store,
    remote: server.remote,
    now: () => new Date(Date.UTC(2026, 11, 17, 12, 0, tick++)),
  });
  const work = createFolderWork(async () => engine);
  server.seed('workspaces', { ...MAIN, deleted_at: null, deleted_contents: null });
  server.seed('workspaces', { id: 'school', name: 'School', position: 1, is_main: false });
  return { store, server, engine, work };
}

const item = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  body: `text of ${id}`,
  title: id,
  workspace_id: 'school',
  ...over,
});

describe('folders in the sync engine', () => {
  it('pulls them with the rest and lists the live ones by name', async () => {
    const { engine, server, work } = setup();
    server.seed('folders', { id: 'b', workspace_id: 'school', parent_id: null, name: 'Maths' });
    server.seed('folders', { id: 'a', workspace_id: 'school', parent_id: null, name: 'Art' });
    server.seed('folders', { id: 'x', workspace_id: 'school', name: 'Old', deleted_at: 'd' });
    await engine.pull();
    expect((await work.list()).map((f) => f.name)).toEqual(['Art', 'Maths']);
    expect(await engine.row('folders', 'a')).toMatchObject({ pending: false });
  });

  it('sends a folder before the note made in it, however the queue was folded', async () => {
    const { engine, server, work } = setup();
    await engine.pull();
    server.state.down = true;
    const note = await engine.create('notes', { body: 'before', workspace_id: 'school' });
    const maths = await work.create('school', null, 'Maths');
    const algebra = await work.create('school', maths.id, 'Algebra');
    // folded into the note's own create, which is queued ahead of both folders
    await work.moveItem('notes', note.id, { folder: algebra.id });
    const made = await engine.create('docs', {
      body: 'in',
      workspace_id: 'school',
      folder_id: algebra.id,
    });
    server.state.down = false;
    server.log.length = 0;
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(server.log.filter((l) => l.startsWith('insert'))).toHaveLength(4);
    expect(server.get('folders', algebra.id)).toMatchObject({ parent_id: maths.id });
    expect(server.get('notes', note.id)).toMatchObject({
      folder_id: algebra.id,
      workspace_id: 'school',
    });
    expect(server.get('docs', made.id)).toMatchObject({ folder_id: algebra.id });
    expect(engine.status().refused).toBe(0);
  });

  it('keeps an offline create, move and delete in order and lands the delete on the items', async () => {
    const { engine, server, work } = setup();
    server.seed('notes', item('n1'));
    server.seed('notes', item('n2'));
    await engine.pull();
    server.state.down = true;
    const maths = await work.create('school', null, 'Maths');
    await work.moveItem('notes', 'n1', { folder: maths.id });
    await work.moveItem('notes', 'n2', { folder: maths.id });
    await work.rename(maths.id, 'Maths 2');
    // shown at once, in place
    expect(await engine.row('notes', 'n1')).toMatchObject({ folder_id: maths.id });
    await work.remove(maths.id, 'move');
    server.state.down = false;
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(server.get('folders', maths.id)).toMatchObject({ name: 'Maths 2' });
    expect(server.get('folders', maths.id)?.deleted_at).toBeTruthy();
    // the server moved them up and the pull after the delete brought that down
    expect(await engine.row('notes', 'n1')).toMatchObject({ folder_id: null, pending: false });
    expect(await engine.row('notes', 'n2')).toMatchObject({ folder_id: null, pending: false });
  });

  it('trashes the items and the subfolders of a folder deleted with its items, and Undo brings the folders back', async () => {
    const { engine, server, work } = setup();
    server.seed('folders', { id: 'm', workspace_id: 'school', parent_id: null, name: 'Maths' });
    server.seed('folders', { id: 'al', workspace_id: 'school', parent_id: 'm', name: 'Algebra' });
    server.seed('notes', item('n1', { folder_id: 'm' }));
    await engine.pull();
    await work.remove('m', 'trash');
    await engine.syncNow();
    expect(await engine.row('notes', 'n1')).toMatchObject({ trashed_at: expect.any(String) });
    expect(await engine.row('folders', 'al')).toMatchObject({ deleted_contents: 'trash' });
    await work.restore('m');
    expect(server.get('folders', 'm')).toMatchObject({ deleted_at: expect.anything() });
    await engine.syncNow();
    expect(server.get('folders', 'm')?.deleted_at ?? null).toBeNull();
  });

  it('moves an item to the top of another workspace without its folder', async () => {
    const { engine, server, work } = setup();
    server.seed('folders', { id: 'm', workspace_id: 'school', parent_id: null, name: 'Maths' });
    server.seed('notes', item('n1', { folder_id: 'm' }));
    await engine.pull();
    await work.moveItem('notes', 'n1', { workspace: 'main' });
    expect(await engine.row('notes', 'n1')).toMatchObject({
      workspace_id: 'main',
      folder_id: null,
    });
    await engine.syncNow();
    expect(server.get('notes', 'n1')).toMatchObject({ workspace_id: 'main', folder_id: null });
  });

  it('refuses what cannot be a folder on this device', async () => {
    const { engine, work } = setup();
    await engine.pull();
    const a = await work.create('school', null, 'A');
    const b = await work.create('school', a.id, 'B');
    await expect(work.move(a.id, b.id)).rejects.toThrow('inside itself');
    await expect(work.move(a.id, a.id)).rejects.toThrow('inside itself');
    await expect(work.create('main', a.id, 'x')).rejects.toThrow('same workspace');
    await expect(work.create('school', 'nope', 'x')).rejects.toThrow('not on this device');
    await expect(work.create('school', null, 'x'.repeat(201))).rejects.toThrow('200');
    await expect(work.moveItem('notes', 'n', { folder: 'nope' })).rejects.toThrow(
      'not on this device',
    );
    await expect(work.remove('nope', 'move')).rejects.toThrow('not on this device');
    await work.move(b.id, null);
    expect((await work.list()).find((f) => f.id === b.id)?.parentId).toBeNull();
  });

  it('names the folder a note was moved to even when it is deleted, and the view settles it as the server does', async () => {
    const { engine, server, work } = setup();
    await engine.pull();
    const outer = await work.create('school', null, 'Outer');
    const inner = await work.create('school', outer.id, 'Inner');
    await work.remove(inner.id, 'move');
    const note = await engine.create('notes', { body: 'x', workspace_id: 'school' });
    await work.moveItem('notes', note.id, { folder: inner.id });
    const queued = (await engine.row('notes', note.id))!;
    expect(queued).toMatchObject({ folder_id: inner.id });
    const folders = (await engine.rows('folders')).map(parseFolder);
    expect(settleFolderRow(queued, folders)).toMatchObject({ folder_id: outer.id });
    await engine.syncNow();
    expect(server.get('notes', note.id)).toMatchObject({ folder_id: outer.id });
  });

  it('keeps a note live in the view only when the server would: a folder deleted with its items trashes it', async () => {
    const { engine, server, work } = setup();
    server.seed('folders', { id: 'm', workspace_id: 'school', parent_id: null, name: 'M' });
    server.seed('notes', item('n1'));
    await engine.pull();
    await work.remove('m', 'trash');
    await work.moveItem('notes', 'n1', { folder: 'm' });
    expect(await engine.row('notes', 'n1')).toMatchObject({ folder_id: 'm' });
    const folders = (await engine.rows('folders')).map(parseFolder);
    expect(settleFolderRow((await engine.row('notes', 'n1'))!, folders)).toMatchObject({
      trashed_at: expect.any(String),
    });
    await engine.syncNow();
    expect(server.get('notes', 'n1')).toMatchObject({
      folder_id: 'm',
      trashed_at: expect.any(String),
    });
  });
});

describe('a folder the server refuses', () => {
  it('is dropped, and what was queued into it or under it goes to the workspace top', async () => {
    const { store, engine, server, work } = setup();
    server.seed('notes', item('n1'));
    await engine.pull();
    server.state.down = true;
    const bad = await work.create('school', null, 'Bad');
    const sub = await work.create('school', bad.id, 'Sub');
    await work.moveItem('notes', 'n1', { folder: bad.id });
    const fresh = await engine.create('notes', {
      body: 'new',
      workspace_id: 'school',
      folder_id: bad.id,
    });
    server.state.refuse.add(bad.id);
    server.state.down = false;
    const removed: number[] = [];
    const removeOp = store.removeOp.bind(store);
    store.removeOp = async (seq) => {
      removed.push(seq);
      return removeOp(seq);
    };
    const createSeq = (await store.getQueue()).find((q) => q.id === bad.id)!.seq;
    await engine.syncNow();
    // dropped together with the rewrite of what pointed at it, never on its own
    expect(removed).not.toContain(createSeq);
    expect(await engine.unsynced()).toBe(0);
    expect(engine.status().refused).toBe(0);
    expect((await work.list()).map((f) => f.id)).toEqual([sub.id]);
    expect(server.get('folders', sub.id)).toMatchObject({ parent_id: null });
    expect(server.get('notes', 'n1')).toMatchObject({ folder_id: null, workspace_id: 'school' });
    expect(server.get('notes', fresh.id)).toMatchObject({ folder_id: null });
    expect(await engine.row('notes', fresh.id)).toMatchObject({ folder_id: null });
  });

  it('a refused rename is dropped and the server copy taken back', async () => {
    const { engine, server, work } = setup();
    server.seed('folders', { id: 'm', workspace_id: 'school', parent_id: null, name: 'Maths' });
    await engine.pull();
    await work.rename('m', 'Math');
    server.failNext(new (await import('../src/request')).ApiError('refused', 400, '23514'));
    await engine.syncNow();
    expect(engine.status().refused).toBe(0);
    expect(await engine.row('folders', 'm')).toMatchObject({ name: 'Maths', pending: false });
  });

  it('a notes workspace the server refused takes its folders to Main too', async () => {
    const { engine, server, work } = setup();
    await engine.pull();
    server.state.down = true;
    const { createWorkspaceWork } = await import('../src/workspaces');
    const made = await createWorkspaceWork(async () => engine).create('x');
    const folder = await work.create(made.id, null, 'In x');
    server.state.refuse.add(made.id);
    server.state.down = false;
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(server.get('folders', folder.id)).toMatchObject({ workspace_id: 'main' });
  });
});

describe('folders and a later pull', () => {
  it('takes a realtime change of a folder and drops one that is gone', async () => {
    const { engine, server } = setup();
    server.seed('folders', { id: 'm', workspace_id: 'school', parent_id: null, name: 'Maths' });
    await engine.pull();
    server.external('folders', 'm', { name: 'Math' });
    await engine.applyChange('folders', { type: 'update', id: 'm' });
    expect(await engine.row('folders', 'm')).toMatchObject({ name: 'Math' });
    server.rows.folders.delete('m');
    await engine.applyChange('folders', { type: 'delete', id: 'm' });
    expect(await engine.row('folders', 'm')).toBeNull();
  });

  it('wipes them with the rest of the copy', async () => {
    const { store, engine, server } = setup();
    server.seed('folders', { id: 'm', workspace_id: 'school', name: 'Maths' });
    await engine.pull();
    await store.wipe();
    expect(await store.getRows('folders')).toEqual([]);
  });
});
