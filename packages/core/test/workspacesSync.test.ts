import { describe, expect, it } from 'vitest';
import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { pushQueue } from '../src/sync/push';
import { createWorkspaceWork, parseWorkspace, settleRow } from '../src/workspaces';
import { createFakeServer, networkError, permanentError } from './syncFake';

const MAIN = { id: 'main', is_main: true, name: 'Main', position: 0 };

function setup() {
  const store = createMemoryStore();
  const server = createFakeServer();
  let tick = 0;
  const engine = createSyncEngine({
    store,
    remote: server.remote,
    now: () => new Date(Date.UTC(2026, 10, 19, 12, 0, tick++)),
  });
  const work = createWorkspaceWork(async () => engine);
  server.seed('workspaces', { ...MAIN, deleted_at: null, deleted_contents: null });
  return { store, server, engine, work };
}

const item = (id: string, workspace_id: string, over: Record<string, unknown> = {}) => ({
  id,
  body: `text of ${id}`,
  title: id,
  workspace_id,
  ...over,
});

describe('workspaces in the sync engine', () => {
  it('pulls them with the notes and docs', async () => {
    const { engine, work } = setup();
    await engine.pull();
    expect((await work.list()).map((w) => w.id)).toEqual(['main']);
    expect((await engine.rows('workspaces'))[0]).toMatchObject({ name: 'Main', pending: false });
  });

  it('creates one offline with an empty name, renames it, and sends it when the server is back', async () => {
    const { engine, server, work } = setup();
    await engine.pull();
    server.state.down = true;
    const made = await work.create();
    await work.rename(made.id, '');
    await work.rename(made.id, 'Reading');
    await work.rename(made.id, '');
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(1);
    expect((await work.list()).map((w) => w.name)).toEqual(['Main', '']);

    server.state.down = false;
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(server.get('workspaces', made.id)).toMatchObject({ name: '', position: 1 });
    expect(server.get('workspaces', made.id)).not.toHaveProperty('is_main');
  });

  it('puts new workspaces after the others', async () => {
    const { engine, work } = setup();
    await engine.pull();
    const a = await work.create('a');
    const b = await work.create('b');
    expect(b.position).toBeGreaterThan(a.position);
    expect((await work.list()).map((w) => w.name)).toEqual(['Main', 'a', 'b']);
  });

  it('renames Main, never deletes it', async () => {
    const { engine, server, work } = setup();
    await engine.pull();
    await work.rename('main', 'Home');
    await engine.syncNow();
    expect(server.get('workspaces', 'main')).toMatchObject({ name: 'Home' });
    await expect(work.remove('main', 'move')).rejects.toThrow();
    expect(await engine.unsynced()).toBe(0);
  });

  it('keeps the last writer on a rename and never makes a conflict of it', async () => {
    const { engine, server, work } = setup();
    server.seed('workspaces', { id: 'w1', name: 'before', position: 1, is_main: false });
    await engine.pull();
    await work.rename('w1', 'mine');
    server.external('workspaces', 'w1', { name: 'theirs' });
    await engine.syncNow();
    expect(server.get('workspaces', 'w1')).toMatchObject({ name: 'mine' });
    expect(await engine.conflicts()).toEqual([]);
  });

  it('deleting moves the contents to Main and the notes show there after the push', async () => {
    const { engine, server, work } = setup();
    server.seed('workspaces', { id: 'w1', name: 'Work', position: 1, is_main: false });
    server.seed('notes', item('n1', 'w1'));
    server.seed('docs', item('d1', 'w1'));
    await engine.pull();
    await work.remove('w1', 'move');
    expect((await work.list()).map((w) => w.id)).toEqual(['main']);
    await engine.syncNow();
    expect(server.get('workspaces', 'w1')).toMatchObject({ deleted_contents: 'move' });
    expect(await engine.row('notes', 'n1')).toMatchObject({ workspace_id: 'main' });
    expect(await engine.row('docs', 'd1')).toMatchObject({ workspace_id: 'main' });
  });

  it('deleting can trash the contents, which keep their workspace for the Trash to name', async () => {
    const { engine, server, work } = setup();
    server.seed('workspaces', { id: 'w1', name: 'Work', position: 1, is_main: false });
    server.seed('notes', item('n1', 'w1'));
    await engine.pull();
    await work.remove('w1', 'trash');
    await engine.syncNow();
    const note = await engine.row('notes', 'n1');
    expect(note).toMatchObject({ workspace_id: 'w1' });
    expect(note?.trashed_at).not.toBeNull();
  });

  it('undoes a delete of an empty workspace, even before the delete was sent', async () => {
    const { engine, server, work } = setup();
    const made = await work.create('Scratch');
    await engine.syncNow();
    server.state.down = true;
    await work.remove(made.id, 'move');
    await work.restore(made.id);
    expect((await work.list()).map((w) => w.id)).toContain(made.id);
    server.state.down = false;
    await engine.syncNow();
    expect(server.get('workspaces', made.id)).toMatchObject({ deleted_at: null });
  });

  it('a workspace made and deleted while offline goes up as one row', async () => {
    const { engine, server, work } = setup();
    await engine.pull();
    server.state.down = true;
    const made = await work.create('Quick');
    await work.remove(made.id, 'move');
    server.state.down = false;
    await engine.syncNow();
    expect(server.get('workspaces', made.id)).toMatchObject({
      name: 'Quick',
      deleted_contents: 'move',
    });
    expect(await engine.unsynced()).toBe(0);
  });

  it('moves a note or doc, offline too, and a deleted target means Main', async () => {
    const { engine, server, work } = setup();
    server.seed('workspaces', { id: 'w1', name: 'Work', position: 1, is_main: false });
    server.seed('workspaces', {
      id: 'w2',
      name: 'Old',
      position: 2,
      is_main: false,
      deleted_at: 'x',
      deleted_contents: 'move',
    });
    server.seed('notes', item('n1', 'main'));
    server.seed('docs', item('d1', 'main'));
    await engine.pull();
    server.state.down = true;
    await work.move('notes', 'n1', 'w1');
    await work.move('docs', 'd1', 'w2');
    expect(await engine.row('notes', 'n1')).toMatchObject({ workspace_id: 'w1', pending: true });
    expect(await engine.row('docs', 'd1')).toMatchObject({ workspace_id: 'main' });
    server.state.down = false;
    await engine.syncNow();
    expect(server.get('notes', 'n1')).toMatchObject({ workspace_id: 'w1' });
    expect(server.get('docs', 'd1')).toMatchObject({ workspace_id: 'main' });
  });

  it('a move keeps the note when the text is in conflict', async () => {
    const { engine, server, work } = setup();
    server.seed('workspaces', { id: 'w1', name: 'Work', position: 1, is_main: false });
    server.seed('notes', item('n1', 'main', { body: 'one\ntwo\nthree' }));
    await engine.pull();
    await engine.update('notes', 'n1', { body: 'ONE\ntwo\nthree' });
    server.external('notes', 'n1', { body: 'uno\ntwo\nthree' });
    await work.move('notes', 'n1', 'w1');
    await engine.syncNow();
    expect(await engine.conflicts()).toHaveLength(1);
    expect(server.get('notes', 'n1')).toMatchObject({ workspace_id: 'w1' });
    expect(await engine.row('notes', 'n1')).toMatchObject({ workspace_id: 'w1' });
  });

  it('a workspace the server refuses is dropped and the server copy taken back', async () => {
    const { engine, server, work } = setup();
    await engine.pull();
    const made = await work.create('x');
    server.state.refuse.add(made.id);
    await engine.syncNow();
    expect(engine.status().refused).toBe(0);
    expect(await engine.unsynced()).toBe(0);
    expect((await work.list()).map((w) => w.id)).toEqual(['main']);
  });

  it('notes queued into a workspace the server refused to make go to Main', async () => {
    const { engine, server, work } = setup();
    server.seed('notes', item('n1', 'main'));
    await engine.pull();
    server.state.down = true;
    const made = await work.create('x');
    await work.move('notes', 'n1', made.id);
    const fresh = await engine.create('notes', { body: 'new', workspace_id: made.id });
    server.state.refuse.add(made.id);
    server.state.down = false;
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(server.get('notes', 'n1')).toMatchObject({ workspace_id: 'main' });
    expect(server.get('notes', fresh.id)).toMatchObject({ workspace_id: 'main' });
    expect(await engine.row('notes', fresh.id)).toMatchObject({ workspace_id: 'main' });
  });

  it('a delete after a rename keeps its place behind a note moving out', async () => {
    const { engine, server, work } = setup();
    server.seed('workspaces', { id: 'w1', name: 'Work', position: 1, is_main: false });
    server.seed('notes', item('n1', 'w1'));
    await engine.pull();
    server.state.down = true;
    await work.rename('w1', 'Old work');
    await work.move('notes', 'n1', 'main');
    await work.remove('w1', 'trash');
    server.state.down = false;
    await engine.syncNow();
    expect(server.get('notes', 'n1')).toMatchObject({ workspace_id: 'main', trashed_at: null });
    expect(server.get('workspaces', 'w1')).toMatchObject({
      name: 'Old work',
      deleted_contents: 'trash',
    });
  });

  it('refuses to move into a workspace it does not know', async () => {
    const { engine, server, work } = setup();
    server.seed('notes', item('n1', 'main'));
    await engine.pull();
    await expect(work.move('notes', 'n1', 'nowhere')).rejects.toThrow();
    expect(await engine.unsynced()).toBe(0);
  });

  it('refuses to delete a workspace it does not know and a name over 200 characters', async () => {
    const { engine, work } = setup();
    await engine.pull();
    await expect(work.remove('nowhere', 'move')).rejects.toThrow();
    await expect(work.create('x'.repeat(201))).rejects.toThrow('200');
    await expect(work.rename('main', 'é'.repeat(201))).rejects.toThrow('200');
    await work.rename('main', '😀'.repeat(200));
    expect(await engine.unsynced()).toBe(1);
  });

  it('a note moved into a workspace then deleted with its contents trashed ends in the trash', async () => {
    const { engine, server, work } = setup();
    server.seed('notes', item('n1', 'main'));
    await engine.pull();
    server.state.down = true;
    const made = await work.create('Trip');
    await work.move('notes', 'n1', made.id);
    await work.remove(made.id, 'trash');
    const all = (await engine.rows('workspaces')).map(parseWorkspace);
    const shown = settleRow((await engine.row('notes', 'n1'))!, all);
    expect(shown).toMatchObject({ workspace_id: made.id });
    expect(shown.trashed_at).not.toBeNull();

    server.state.down = false;
    await engine.syncNow();
    expect(server.get('notes', 'n1')).toMatchObject({ workspace_id: made.id });
    expect(server.get('notes', 'n1')?.trashed_at).not.toBeNull();
    const note = await engine.row('notes', 'n1');
    expect(note).toMatchObject({ workspace_id: made.id, pending: false });
    expect(note?.trashed_at).not.toBeNull();
  });

  it('a delete that landed is not sent again when the refresh after it fails', async () => {
    const { engine, server, work } = setup();
    server.seed('workspaces', { id: 'w1', name: 'Work', position: 1, is_main: false });
    server.seed('notes', item('n1', 'w1'));
    await engine.pull();
    await work.remove('w1', 'move');
    const pull = server.remote.pull;
    server.remote.pull = async () => {
      server.remote.pull = pull;
      throw networkError();
    };
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    // restored on another device meanwhile: a retry must not delete it again
    server.external('workspaces', 'w1', { deleted_at: null, deleted_contents: null });
    await engine.syncNow();
    expect(server.get('workspaces', 'w1')).toMatchObject({ deleted_at: null });
    expect(await engine.row('notes', 'n1')).toMatchObject({ workspace_id: 'main' });
  });

  it('a refresh the server refuses after a delete landed drops nothing and asks for a pull', async () => {
    const { engine, store, server, work } = setup();
    server.seed('workspaces', { id: 'w1', name: 'Work', position: 1, is_main: false });
    server.seed('notes', item('n1', 'w1'));
    await engine.pull();
    await work.remove('w1', 'move');
    const pull = server.remote.pull;
    server.remote.pull = async () => {
      server.remote.pull = pull;
      throw permanentError();
    };
    const outcome = await pushQueue({
      store,
      remote: server.remote,
      now: () => new Date(),
      setBusy: () => undefined,
      onChange: () => undefined,
      onOwn: () => undefined,
    });
    expect(outcome).toEqual({ kind: 'retry' });
    expect(await engine.unsynced()).toBe(0);
    expect(server.get('workspaces', 'w1')?.deleted_at).toBeTruthy();
    expect((await engine.row('workspaces', 'w1'))?.deleted_at).toBeTruthy();
    await engine.syncNow();
    expect(await engine.row('notes', 'n1')).toMatchObject({ workspace_id: 'main' });
  });
});
