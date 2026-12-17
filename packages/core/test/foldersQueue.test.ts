import { describe, expect, it } from 'vitest';
import { createFolderWork, parseFolder, settleFolderRow } from '../src/folders';
import { createWorkspaceWork } from '../src/workspaces';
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

describe('folder ops keep their place in the queue', () => {
  it('deletes a folder with its contents after the folders and notes made under it', async () => {
    const { engine, server, work } = setup();
    await engine.pull();
    server.state.down = true;
    const a = await work.create('school', null, 'A');
    const b = await work.create('school', a.id, 'B');
    const note = await engine.create('notes', {
      body: 'in b',
      workspace_id: 'school',
      folder_id: b.id,
    });
    await work.remove(a.id, 'trash');
    server.state.down = false;
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(server.get('folders', b.id)?.deleted_at).toBeTruthy();
    expect(server.get('notes', note.id)?.trashed_at).toBeTruthy();
  });

  it('restores a folder at its place, not into its create', async () => {
    const { engine, server, work } = setup();
    await engine.pull();
    server.state.down = true;
    const a = await work.create('school', null, 'A');
    await work.remove(a.id, 'move');
    await work.restore(a.id);
    const ops = (await engine.unsynced()) >= 3;
    server.state.down = false;
    await engine.syncNow();
    expect(ops).toBe(true);
    expect(server.get('folders', a.id)?.deleted_at ?? null).toBeNull();
  });

  it('sends two tabs creates and re-parents that wait on each other in order', async () => {
    const { store, server, engine: one, work: workOne } = setup();
    let tick = 100;
    const two = createSyncEngine({
      store,
      remote: server.remote,
      now: () => new Date(Date.UTC(2026, 11, 17, 13, 0, tick++)),
    });
    const workTwo = createFolderWork(async () => two);
    await one.pull();
    server.state.down = true;
    const a = await workOne.create('school', null, 'A');
    const b = await workTwo.create('school', a.id, 'B');
    await workOne.move(b.id, null);
    await workOne.move(a.id, b.id);
    server.state.down = false;
    await one.syncNow();
    expect(await one.unsynced()).toBe(0);
    expect(one.status().refused).toBe(0);
    expect(server.get('folders', b.id)).toMatchObject({ parent_id: null });
    expect(server.get('folders', a.id)).toMatchObject({ parent_id: b.id });
  });

  it('keeps a rename, a move out and a move in as queued, so the server never sees a cycle', async () => {
    const { engine, server, work } = setup();
    server.seed('folders', { id: 'a', workspace_id: 'school', parent_id: null, name: 'A' });
    server.seed('folders', { id: 'b', workspace_id: 'school', parent_id: 'a', name: 'B' });
    await engine.pull();
    server.state.down = true;
    await work.rename('a', 'A2');
    await work.move('b', null);
    await work.move('a', 'b');
    server.state.down = false;
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(engine.status().refused).toBe(0);
    expect(server.get('folders', 'a')).toMatchObject({ name: 'A2', parent_id: 'b' });
    expect(server.get('folders', 'b')).toMatchObject({ parent_id: null });
  });
});

describe('a queued folder delete in the view', () => {
  const seed = (server: ReturnType<typeof setup>['server']) => {
    server.seed('folders', { id: 'a', workspace_id: 'school', parent_id: null, name: 'A' });
    server.seed('folders', { id: 'b', workspace_id: 'school', parent_id: 'a', name: 'B' });
    server.seed('notes', item('n1', { folder_id: 'b' }));
  };

  it('deletes the folders below with it and hides their notes from a folder scope', async () => {
    const { engine, server, work } = setup();
    seed(server);
    await engine.pull();
    await work.remove('a', 'trash');
    expect((await work.list()).map((f) => f.id)).toEqual([]);
    const folders = (await engine.rows('folders')).map(parseFolder);
    expect(settleFolderRow((await engine.row('notes', 'n1'))!, folders)).toMatchObject({
      trashed_at: expect.any(String),
    });
  });

  it('puts the live subfolders one level up when the contents move', async () => {
    const { engine, server, work } = setup();
    seed(server);
    await engine.pull();
    await work.remove('a', 'move');
    expect((await work.list()).map((f) => [f.id, f.parentId])).toEqual([['b', null]]);
  });

  it('brings the folders deleted with it back on Undo, and leaves earlier deletes alone', async () => {
    const { engine, server, work } = setup();
    seed(server);
    server.seed('folders', {
      id: 'old',
      workspace_id: 'school',
      parent_id: 'a',
      name: 'Old',
      deleted_at: 'x',
      deleted_contents: 'trash',
    });
    await engine.pull();
    await work.remove('a', 'trash');
    await work.restore('a');
    expect((await work.list()).map((f) => f.id).sort()).toEqual(['a', 'b']);
  });
});

describe('a note moved to another workspace', () => {
  it('leaves its folder behind at once, so it shows at the top of the new workspace', async () => {
    const { engine, server } = setup();
    server.seed('folders', { id: 'm', workspace_id: 'school', parent_id: null, name: 'M' });
    server.seed('notes', item('n1', { folder_id: 'm' }));
    await engine.pull();
    server.state.down = true;
    await createWorkspaceWork(async () => engine).move('notes', 'n1', 'main');
    expect(await engine.row('notes', 'n1')).toMatchObject({
      workspace_id: 'main',
      folder_id: null,
    });
  });
});
