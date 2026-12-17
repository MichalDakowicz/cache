import { describe, expect, it } from 'vitest';
import { createFolderWork } from '../src/folders';
import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { nextRun } from '../src/sync/pushBatch';
import { FAILING_ATTEMPTS } from '../src/sync/status';
import type { QueuedOp } from '../src/sync/types';
import { createWorkspaceWork } from '../src/workspaces';
import { createFakeServer, permanentError, transientError } from './syncFake';

function setup() {
  const store = createMemoryStore();
  const server = createFakeServer();
  const engine = createSyncEngine({ store, remote: server.remote });
  const folders = createFolderWork(async () => engine);
  const workspaces = createWorkspaceWork(async () => engine);
  server.seed('workspaces', { id: 'main', name: 'Main', is_main: true });

  async function failNextAttemptAtThreshold() {
    const [first] = await store.getQueue();
    await store.updateOp({ ...first!, attempts: FAILING_ATTEMPTS - 1 });
  }

  return { store, engine, server, folders, workspaces, failNextAttemptAtThreshold };
}

describe('folder pushes after a transient failure', () => {
  it('holds a dependent move and ancestor delete while an unrelated move lands', async () => {
    const { store, server, engine, folders, failNextAttemptAtThreshold } = setup();
    for (const [id, parent_id] of [
      ['root', null],
      ['a', 'root'],
      ['b', 'a'],
      ['c', null],
      ['d', null],
    ] as const) {
      server.seed('folders', { id, parent_id, workspace_id: 'main', name: id });
    }
    const update = server.remote.update;
    const sent: string[] = [];
    let bFails = true;
    server.remote.update = (table, id, patch, base) => {
      sent.push(id);
      if (id === 'b' && bFails) throw transientError();
      if (id === 'a' && server.get('folders', 'b')?.parent_id === 'a') throw permanentError();
      return update(table, id, patch, base);
    };
    await engine.pull();
    await folders.move('b', null);
    await folders.move('a', 'b');
    await folders.remove('root', 'move');
    await folders.move('c', 'd');
    await failNextAttemptAtThreshold();

    await engine.syncNow();
    expect(sent).toEqual(['b', 'c']);
    expect((await store.getQueue()).map((op) => op.id)).toEqual(['b', 'a', 'root']);
    expect(server.get('folders', 'c')?.parent_id).toBe('d');

    bFails = false;
    await engine.syncNow();
    expect(sent).toEqual(['b', 'c', 'b', 'a', 'root']);
    expect(await engine.unsynced()).toBe(0);
    expect(server.get('folders', 'b')?.parent_id).toBeNull();
    expect(server.get('folders', 'a')?.parent_id).toBe('b');
    expect(server.get('folders', 'root')?.deleted_at).toBeTruthy();
  });

  it.each(['lands', 'is permanently refused'] as const)(
    'releases both dependent moves when a stuck folder create %s',
    async (outcome) => {
      const { store, server, engine, folders, failNextAttemptAtThreshold } = setup();
      server.seed('folders', { id: 'b', parent_id: null, workspace_id: 'main' });
      server.seed('folders', { id: 'a', parent_id: 'b', workspace_id: 'main' });
      server.seed('folders', { id: 'other', parent_id: null, workspace_id: 'main' });
      const insert = server.remote.insert;
      const update = server.remote.update;
      const sent: string[] = [];
      let firstAttempt = true;
      server.remote.insert = (table, row) => {
        sent.push(String(row.id));
        if (row.id === 'new') {
          if (firstAttempt) throw transientError();
          if (outcome === 'is permanently refused') throw permanentError();
        }
        return insert(table, row);
      };
      server.remote.update = (table, id, patch, base) => {
        sent.push(id);
        if (id === 'b' && server.get('folders', 'a')?.parent_id === 'b') throw permanentError();
        return update(table, id, patch, base);
      };
      await engine.pull();
      await engine.create('folders', { name: 'New', workspace_id: 'main', parent_id: null }, 'new');
      await folders.move('a', 'new');
      await folders.move('b', 'a');
      await folders.rename('other', 'Renamed');
      await failNextAttemptAtThreshold();

      await engine.syncNow();
      expect(sent).toEqual(['new', 'other']);
      expect((await store.getQueue()).map((op) => op.id)).toEqual(['new', 'a', 'b']);

      firstAttempt = false;
      await engine.syncNow();
      expect(sent).toEqual(['new', 'other', 'new', 'a', 'b']);
      expect(await engine.unsynced()).toBe(0);
      expect(server.get('folders', 'a')?.parent_id).toBe(outcome === 'lands' ? 'new' : null);
      expect(server.get('folders', 'b')?.parent_id).toBe('a');
    },
  );

  it('holds folder writes in a workspace behind its trash delete and restore', async () => {
    const { store, server, engine, folders, workspaces, failNextAttemptAtThreshold } = setup();
    server.seed('workspaces', { id: 'school', name: 'School' });
    server.seed('folders', { id: 'existing', name: 'Existing', workspace_id: 'school' });
    const update = server.remote.update;
    let deleteFails = true;
    server.remote.update = (table, id, patch, base) => {
      if (id === 'school' && deleteFails) throw transientError();
      return update(table, id, patch, base);
    };
    await engine.pull();
    await workspaces.remove('school', 'trash');
    await workspaces.restore('school');
    const later = await folders.create('school', null, 'Later');
    await folders.rename('existing', 'Renamed');
    const other = await folders.create('main', null, 'Elsewhere');
    await failNextAttemptAtThreshold();

    await engine.syncNow();
    expect(server.get('folders', later.id)).toBeNull();
    expect(server.get('folders', 'existing')?.name).toBe('Existing');
    expect(server.get('folders', other.id)?.workspace_id).toBe('main');
    expect((await store.getQueue()).map((op) => op.id)).toEqual([
      'school',
      'school',
      later.id,
      'existing',
    ]);

    deleteFails = false;
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(server.get('workspaces', 'school')?.deleted_at).toBeNull();
    expect(server.get('folders', later.id)?.workspace_id).toBe('school');
    expect(server.get('folders', 'existing')?.name).toBe('Renamed');
  });

  it('sends the folder writes a stalled workspace delete held once that delete is refused for good', async () => {
    const { store, server, engine, folders, workspaces, failNextAttemptAtThreshold } = setup();
    server.seed('workspaces', { id: 'school', name: 'School' });
    server.seed('folders', { id: 'existing', name: 'Existing', workspace_id: 'school' });
    const update = server.remote.update;
    let mode: 'transient' | 'refused' = 'transient';
    server.remote.update = (table, id, patch, base) => {
      if (id === 'school' && 'deleted_at' in patch && patch.deleted_at) {
        throw mode === 'transient' ? transientError() : permanentError();
      }
      return update(table, id, patch, base);
    };
    await engine.pull();
    await workspaces.remove('school', 'trash');
    const later = await folders.create('school', null, 'Later');
    await folders.rename('existing', 'Renamed');
    await failNextAttemptAtThreshold();

    await engine.syncNow();
    expect(server.get('folders', later.id)).toBeNull();
    expect(server.get('folders', 'existing')?.name).toBe('Existing');
    expect((await store.getQueue()).map((op) => op.id)).toEqual(['school', later.id, 'existing']);

    mode = 'refused';
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(server.get('workspaces', 'school')?.deleted_at ?? null).toBeNull();
    expect(server.get('folders', later.id)?.workspace_id).toBe('school');
    expect(server.get('folders', 'existing')?.name).toBe('Renamed');
  });

  it('reads the folders once for a long queue, not once per op sent', async () => {
    const { store, server, engine, folders } = setup();
    server.seed('folders', { id: 'a', name: 'A', workspace_id: 'main' });
    for (let i = 0; i < 15; i++) server.seed('notes', { id: `n${i}`, body: 'x', title: 'x' });
    await engine.pull();
    for (let i = 0; i < 15; i++) await engine.update('notes', `n${i}`, { pinned: true });
    await folders.move('a', null);
    const read = store.getRows.bind(store);
    let reads = 0;
    store.getRows = async (table) => {
      if (table === 'folders') reads++;
      return read(table);
    };
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(reads).toBeLessThanOrEqual(2);
  });

  it('lets a prerequisite create run when the saved queue names its folder before the create', () => {
    const base = {
      table: 'folders',
      baseUpdatedAt: null,
      baseBody: null,
      at: '2026-12-17T12:00:00Z',
    } as const;
    const queue: QueuedOp[] = [
      { ...base, seq: 1, id: 'a', kind: 'update', patch: { parent_id: 'new' } },
      { ...base, seq: 2, id: 'b', kind: 'update', patch: { parent_id: 'a' } },
      { ...base, seq: 3, id: 'new', kind: 'create', patch: { parent_id: null } },
    ];
    expect(nextRun(queue, new Set(), new Set(), false).map((op) => op.id)).toEqual(['new']);
  });
});
