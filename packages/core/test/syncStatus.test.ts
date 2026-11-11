import { describe, expect, it } from 'vitest';
import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { createFakeServer, permanentError } from './syncFake';

function setup() {
  const store = createMemoryStore();
  const server = createFakeServer();
  const engine = createSyncEngine({ store, remote: server.remote });
  return { store, server, engine };
}

describe('status after local writes', () => {
  it('counts a capture made offline right away', async () => {
    const { engine, server } = setup();
    server.state.down = true;
    engine.setOffline(true);
    await engine.create('notes', { body: 'a' }, 'n1');
    expect(engine.status()).toMatchObject({ pending: 1, offline: true });
    expect(await engine.unsynced()).toBe(1);

    await engine.update('notes', 'n1', { body: 'ab' });
    expect(engine.status().pending).toBe(1);
    await engine.create('notes', { body: 'other' }, 'n2');
    expect(engine.status().pending).toBe(2);
    await engine.remove('notes', 'n2');
    expect(engine.status().pending).toBe(1);
    await engine.discard('notes', 'n1');
    expect(engine.status().pending).toBe(0);
  });

  it('tells subscribers about each write', async () => {
    const { engine } = setup();
    const seen: number[] = [];
    engine.subscribe(() => seen.push(engine.status().pending));
    await engine.create('notes', { body: 'a' }, 'n1');
    expect(seen.at(-1)).toBe(1);
  });

  it('reads a queue left by an earlier session and tells listeners', async () => {
    const store = createMemoryStore();
    const server = createFakeServer();
    const first = createSyncEngine({ store, remote: server.remote });
    first.setOffline(true);
    await first.create('notes', { body: 'left' }, 'n1');

    const second = createSyncEngine({ store, remote: server.remote });
    let heard = 0;
    second.subscribe(() => heard++);
    await new Promise((r) => setTimeout(r, 0));
    expect(second.status().pending).toBe(1);
    expect(heard).toBeGreaterThan(0);
  });

  it('keeps parked edits out of pending but in unsynced', async () => {
    const { engine, server } = setup();
    server.failNext(permanentError());
    await engine.create('notes', { body: 'refused' }, 'bad');
    await engine.syncNow();
    expect(engine.status()).toMatchObject({ pending: 0, failing: true });
    expect(await engine.unsynced()).toBe(1);
  });
});

describe('offline flag', () => {
  it('turns on after a network error and off after the next success', async () => {
    const { engine, server } = setup();
    await engine.create('notes', { body: 'x' }, 'n1');
    server.state.down = true;
    await engine.syncNow();
    expect(engine.status()).toMatchObject({ offline: true, pending: 1 });

    server.state.down = false;
    await engine.syncNow();
    expect(engine.status()).toMatchObject({ offline: false, pending: 0 });
  });

  it('turns on after a failed pull alone and off after a good one', async () => {
    const { engine, server } = setup();
    server.state.down = true;
    await engine.pull();
    expect(engine.status().offline).toBe(true);
    server.state.down = false;
    await engine.pull();
    expect(engine.status().offline).toBe(false);
  });

  it('stays on while the device is told it is offline, even if the server answers', async () => {
    const { engine } = setup();
    engine.setOffline(true);
    await engine.syncNow();
    expect(engine.status().offline).toBe(true);
  });
});
