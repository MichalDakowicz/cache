import { describe, expect, it } from 'vitest';
import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { pushQueue } from '../src/sync/push';
import { nextRun } from '../src/sync/pushBatch';
import type { QueuedOp } from '../src/sync/types';
import { createWorkspaceWork, parseWorkspace, settleRow } from '../src/workspaces';
import { createFakeServer, networkError, permanentError, transientError } from './syncFake';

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

describe('workspaces moves, ordering and recovery', () => {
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

  it('holds back ops for a workspace whose create is put aside after repeated 5xx', async () => {
    const { engine, store, server, work } = setup();
    server.seed('notes', item('n1', 'main'));
    server.seed('notes', item('n2', 'main'));
    await engine.pull();
    server.state.down = true;
    const made = await work.create('Trip');
    await work.move('notes', 'n1', made.id);
    const fresh = await engine.create('notes', { body: 'pack list', workspace_id: made.id });
    await engine.update('notes', 'n2', { body: 'still lands' });

    server.state.down = false;
    server.failNext(transientError(), 3);
    await engine.syncNow();
    await engine.syncNow();
    await engine.syncNow();

    expect(engine.status().refused).toBe(0);
    expect(server.get('notes', 'n2')?.body).toBe('still lands');
    expect(server.get('workspaces', made.id)).toBeNull();
    expect(server.get('notes', fresh.id)).toBeNull();
    expect(server.get('notes', 'n1')?.workspace_id).toBe('main');
    expect((await store.getQueue()).every((q) => !q.state)).toBe(true);

    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(engine.status().refused).toBe(0);
    expect(server.get('workspaces', made.id)?.name).toBe('Trip');
    expect(server.get('notes', 'n1')?.workspace_id).toBe(made.id);
    expect(server.get('notes', fresh.id)?.workspace_id).toBe(made.id);
  });

  it('holds back follow-up ops on a row whose create is waiting on an unmade workspace', () => {
    const base = { baseUpdatedAt: null, baseBody: null, at: '2026-11-19T12:00:00.000Z' };
    const queue: QueuedOp[] = [
      { ...base, seq: 1, table: 'workspaces', id: 'w1', kind: 'create', patch: { name: 'Trip' } },
      {
        ...base,
        seq: 2,
        table: 'notes',
        id: 'n1',
        kind: 'create',
        patch: { body: 'hi', workspace_id: 'w1' },
      },
      { ...base, seq: 3, table: 'notes', id: 'n1', kind: 'update', patch: { ai_excluded: true } },
      {
        ...base,
        seq: 4,
        table: 'notes',
        id: 'n2',
        kind: 'create',
        patch: { body: 'ok', workspace_id: 'main' },
      },
    ];
    const run = nextRun(queue, new Set(['workspaces:w1']), new Set(), true);
    expect(run.map((o) => o.seq)).toEqual([4]);
  });

  it('holds back a move and keep-out flag behind a parked-failed create on the same row', async () => {
    const { engine, store, server, work } = setup();
    server.seed('workspaces', { id: 'w1', name: 'Work', position: 1, is_main: false });
    await engine.pull();
    server.state.down = true;
    const fresh = await engine.create('notes', { body: 'bad', workspace_id: 'main' });
    server.state.refuse.add(fresh.id);
    server.state.down = false;
    await engine.syncNow();
    expect(engine.status().refused).toBe(1);
    expect(server.get('notes', fresh.id)).toBeNull();

    await work.move('notes', fresh.id, 'w1');
    await engine.update('notes', fresh.id, { ai_excluded: true });
    await engine.syncNow();
    expect((await store.getQueue()).map((q) => [q.kind, q.state])).toEqual([
      ['create', 'parked-failed'],
      ['update', undefined],
    ]);
    expect(await engine.row('notes', fresh.id)).toMatchObject({
      workspace_id: 'w1',
      ai_excluded: true,
    });

    server.state.refuse.delete(fresh.id);
    await engine.retryFailed();
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(server.get('notes', fresh.id)).toMatchObject({
      body: 'bad',
      workspace_id: 'w1',
      ai_excluded: true,
    });
  });
});
