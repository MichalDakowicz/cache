import { describe, expect, it } from 'vitest';
import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { onRowSaved } from '../src/sync/saved';
import { createFakeServer, transientError } from './syncFake';

function setup() {
  const server = createFakeServer();
  const engine = createSyncEngine({ store: createMemoryStore(), remote: server.remote });
  const saved: string[] = [];
  const stop = onRowSaved((table, id) => saved.push(`${table}:${id}`));
  return { server, engine, saved, stop };
}

describe('row saved announcements', () => {
  it('announces a created and an edited row once the server has it', async () => {
    const { engine, saved, stop } = setup();
    await engine.create('notes', { body: 'hello' }, 'n1');
    expect(saved).toEqual([]);
    await engine.syncNow();
    await engine.update('notes', 'n1', { body: 'hello again' });
    await engine.syncNow();
    stop();
    expect(saved).toEqual(['notes:n1', 'notes:n1']);
  });

  it('stays quiet for a delete', async () => {
    const { engine, saved, stop } = setup();
    await engine.create('notes', { body: 'x' }, 'n1');
    await engine.syncNow();
    await engine.remove('notes', 'n1');
    await engine.syncNow();
    stop();
    expect(saved).toEqual(['notes:n1']);
  });

  it('stays quiet for a failed push and after the listener is removed', async () => {
    const { engine, server, saved, stop } = setup();
    await engine.create('docs', { body: 'x' }, 'd1');
    server.failNext(transientError(), 5);
    await engine.syncNow();
    expect(saved).toEqual([]);
    stop();
    await engine.syncNow();
    expect(saved).toEqual([]);
  });
});
