import { describe, expect, it } from 'vitest';
import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { createFakeServer } from './syncFake';

const CREATED = '2024-03-01T10:00:00.000Z';
const EDITED = '2024-03-02T10:00:00.000Z';

function setup() {
  const server = createFakeServer();
  const inserted: Record<string, unknown>[] = [];
  const remote = {
    ...server.remote,
    insert: (table: 'notes' | 'docs', row: Record<string, unknown>) => {
      inserted.push(row);
      return server.remote.insert(table, row);
    },
  };
  let tick = 0;
  const engine = createSyncEngine({
    store: createMemoryStore(),
    remote,
    now: () => new Date(Date.UTC(2026, 10, 18, 12, 0, tick++)),
  });
  return { engine, server, inserted };
}

describe('create with explicit dates', () => {
  it('keeps them in the local view and in the pushed insert', async () => {
    const { engine, inserted } = setup();
    const row = await engine.create('notes', {
      body: 'a',
      created_at: CREATED,
      updated_at: EDITED,
    });
    expect(row).toMatchObject({ created_at: CREATED, updated_at: EDITED });
    await engine.syncNow();
    expect(inserted[0]).toMatchObject({ created_at: CREATED, updated_at: EDITED });
    expect(await engine.unsynced()).toBe(0);
  });

  it('settles after the insert and still edits cleanly', async () => {
    const { engine, server } = setup();
    const row = await engine.create('notes', {
      body: 'a',
      created_at: CREATED,
      updated_at: EDITED,
    });
    await engine.syncNow();
    await engine.update('notes', row.id, { body: 'b' });
    await engine.syncNow();
    expect(server.get('notes', row.id)?.body).toBe('b');
    expect(await engine.conflicts()).toEqual([]);
  });

  it('stamps a normal create and a normal edit with the clock, as before', async () => {
    const { engine } = setup();
    const row = await engine.create('notes', { body: 'a' });
    expect(row.created_at).toBe(row.updated_at);
    expect(row.created_at).toMatch(/^2026-11-18T12:00:/);
    await engine.syncNow();
    await engine.update('notes', row.id, { body: 'b' });
    expect((await engine.row('notes', row.id))?.updated_at).toMatch(/^2026-11-18T12:00:/);
  });

  it('reads no reminder from the text when remind_at is given', async () => {
    const { engine } = setup();
    const text = 'remind me tomorrow 9am';
    const plain = await engine.create('notes', { body: text });
    const imported = await engine.create('notes', { body: text, remind_at: null });
    expect(plain.remind_at).not.toBeNull();
    expect(imported.remind_at).toBeNull();
  });
});

describe('createMany', () => {
  it('queues every create in one step with one change event, and pushes them all', async () => {
    const { engine, server } = setup();
    await new Promise((r) => setTimeout(r, 0)); // the engine announces its first status once
    let events = 0;
    engine.subscribe(() => events++);
    const n = await engine.createMany(
      'notes',
      Array.from({ length: 300 }, (_, i) => ({ body: `note ${i}`, updated_at: EDITED })),
    );
    expect(n).toBe(300);
    expect(events).toBe(1);
    expect(await engine.unsynced()).toBe(300);
    const rows = await engine.rows('notes');
    expect(rows).toHaveLength(300);
    expect(rows.every((r) => r.updated_at === EDITED && r.kind === 'text')).toBe(true);
    await engine.syncNow();
    expect(await engine.unsynced()).toBe(0);
    expect(server.get('notes', rows[0]?.id ?? '')).not.toBeNull();
  });
});

describe('an edit made before the imported note is pushed', () => {
  it('leaves the date to the server once the text is edited, in the insert', async () => {
    const { engine, inserted } = setup();
    const row = await engine.create('notes', {
      body: 'a',
      created_at: CREATED,
      updated_at: EDITED,
    });
    await engine.update('notes', row.id, { body: 'b' });
    const seen = await engine.row('notes', row.id);
    expect(seen?.created_at).toBe(CREATED);
    expect(seen?.updated_at).toMatch(/^2026-11-18T12:00:/);
    expect(seen?.updated_at).toMatch(/^2026-11-18T12:00:01/);
    await engine.syncNow();
    expect(inserted[0]).toMatchObject({ body: 'b', created_at: CREATED });
    expect(inserted[0]).not.toHaveProperty('updated_at');
  });

  it('keeps the Keep date through a pin toggle', async () => {
    const { engine, inserted } = setup();
    const row = await engine.create('notes', {
      body: 'a',
      created_at: CREATED,
      updated_at: EDITED,
    });
    await engine.update('notes', row.id, { pinned: true });
    expect((await engine.row('notes', row.id))?.updated_at).toBe(EDITED);
    await engine.syncNow();
    expect(inserted[0]).toMatchObject({ pinned: true, updated_at: EDITED });
  });
});
