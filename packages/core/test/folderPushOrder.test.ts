import { describe, expect, it } from 'vitest';
import { createFolderWork } from '../src/folders';
import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { FAILING_ATTEMPTS } from '../src/sync/status';
import { createFakeServer, permanentError, transientError } from './syncFake';

describe('folder pushes after a transient failure', () => {
  it('holds a dependent move and ancestor delete while an unrelated move lands', async () => {
    const store = createMemoryStore();
    const server = createFakeServer();
    const engine = createSyncEngine({ store, remote: server.remote });
    const folders = createFolderWork(async () => engine);
    server.seed('workspaces', { id: 'main', name: 'Main', is_main: true });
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
    const [first] = await store.getQueue();
    await store.updateOp({ ...first!, attempts: FAILING_ATTEMPTS - 1 });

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
});
