import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { createFakeServer, transientError } from './syncFake';

function setup(opts: { start?: boolean } = {}) {
  const store = createMemoryStore();
  const server = createFakeServer();
  let tick = 0;
  const engine = createSyncEngine({
    store,
    remote: server.remote,
    now: () => new Date(Date.UTC(2026, 10, 11, 12, 0, tick++)),
  });
  if (opts.start) engine.start();
  return { store, server, engine };
}

/** Seeds the server, pulls it into the local snapshot. */
async function withNote(body: string, id = 'n1') {
  const s = setup();
  s.server.seed('notes', { id, body, title: body.split('\n')[0] ?? '' });
  await s.engine.pull();
  return s;
}

const serverBody = (s: ReturnType<typeof setup>, id = 'n1') => s.server.get('notes', id)?.body;

afterEach(() => {
  vi.useRealTimers();
});

describe('local writes and a plain push', () => {
  it('creates, edits and deletes a note on the server', async () => {
    const { engine, server, store } = setup();
    const created = await engine.create('notes', { body: 'hello #a' }, 'n1');
    expect(created).toMatchObject({ id: 'n1', pending: true, title: 'hello #a', kind: 'text' });
    expect(await engine.unsynced()).toBe(1);

    await engine.syncNow();
    expect(server.get('notes', 'n1')).toMatchObject({ body: 'hello #a', title: 'hello #a' });
    expect(server.get('notes', 'n1')?.note_tags).toEqual([{ tags: { name: 'a' } }]);
    expect(await engine.unsynced()).toBe(0);
    expect(await engine.row('notes', 'n1')).toMatchObject({ pending: false });
    expect(engine.status()).toMatchObject({ pending: 0, offline: false });
    expect(engine.status().lastSyncedAt).not.toBeNull();

    await engine.update('notes', 'n1', { body: 'hello again' });
    expect((await engine.row('notes', 'n1'))?.pending).toBe(true);
    await engine.syncNow();
    expect(server.get('notes', 'n1')?.body).toBe('hello again');
    expect(server.get('notes', 'n1')?.note_tags).toEqual([]);

    await engine.remove('notes', 'n1');
    expect(await engine.row('notes', 'n1')).toBeNull();
    await engine.syncNow();
    expect(server.get('notes', 'n1')).toBeNull();
    expect(await store.getRows('notes')).toEqual([]);
  });

  it('derives title, checklist kind and docs title when the caller leaves them out', async () => {
    const { engine } = setup();
    const note = await engine.create('notes', { body: '- [ ] milk' });
    expect(note).toMatchObject({ kind: 'checklist', title: 'milk' });
    const doc = await engine.create('docs', { body: '# Plan\ntext' });
    expect(doc).toMatchObject({ title: 'Plan', from_note_id: null });
  });

  it('sends a create that was edited before it left as one insert', async () => {
    const { engine, server } = setup();
    await engine.create('notes', { body: 'a' }, 'n1');
    await engine.update('notes', 'n1', { body: 'ab' });
    await engine.update('notes', 'n1', { pinned: true });
    await engine.syncNow();
    expect(server.log.filter((l) => l === 'insert')).toHaveLength(1);
    expect(server.get('notes', 'n1')).toMatchObject({ body: 'ab', pinned: true });
  });

  it('writes metadata unconditionally: the last write wins', async () => {
    const s = await withNote('keep');
    await s.engine.update('notes', 'n1', { pinned: true });
    s.server.external('notes', 'n1', { body: 'someone else wrote this' });
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toMatchObject({
      pinned: true,
      body: 'someone else wrote this',
    });
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('drops a metadata edit for a row that is gone', async () => {
    const s = await withNote('keep');
    s.server.rows.notes.delete('n1');
    await s.engine.update('notes', 'n1', { pinned: true });
    await s.engine.syncNow();
    expect(await s.engine.unsynced()).toBe(0);
    expect(await s.engine.row('notes', 'n1')).toBeNull();
  });

  it('survives a tag sync failure', async () => {
    const s = setup();
    await s.engine.create('notes', { body: 'x #t' }, 'n1');
    s.server.remote.syncTags = () => Promise.reject(new Error('tags down'));
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('x #t');
    expect(await s.engine.unsynced()).toBe(0);
  });

  it('sends our text when an earlier create attempt had already landed', async () => {
    const s = setup();
    s.server.seed('notes', { id: 'n1', body: 'old' });
    await s.engine.create('notes', { body: 'new' }, 'n1');
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('new');
    expect(await s.engine.unsynced()).toBe(0);
  });
});

describe('concurrent edits', () => {
  it('still saves when only metadata moved on the server', async () => {
    const s = await withNote('one');
    await s.engine.update('notes', 'n1', { body: 'two' });
    s.server.external('notes', 'n1', { pinned: true });
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toMatchObject({ body: 'two', pinned: true });
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('accepts a save whose text is already on the server', async () => {
    const s = await withNote('one');
    await s.engine.update('notes', 'n1', { body: 'same' });
    s.server.external('notes', 'n1', { body: 'same' });
    await s.engine.syncNow();
    expect(await s.engine.unsynced()).toBe(0);
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('merges edits in different places', async () => {
    const s = await withNote('a\nb\nc\nd');
    await s.engine.update('notes', 'n1', { body: 'A\nb\nc\nd' });
    s.server.external('notes', 'n1', { body: 'a\nb\nc\nD' });
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('A\nb\nc\nD');
    expect(s.server.get('notes', 'n1')?.title).toBe('A');
    expect(await s.engine.unsynced()).toBe(0);
    expect(await s.engine.conflicts()).toEqual([]);
    expect((await s.engine.row('notes', 'n1'))?.body).toBe('A\nb\nc\nD');
  });

  it('parks a real conflict with who wrote the other side', async () => {
    const s = await withNote('a\nb');
    await s.engine.update('notes', 'n1', { body: 'x\nb' });
    s.server.external('notes', 'n1', { body: 'y\nb' }, 'dev-1');
    await s.engine.syncNow();

    expect(serverBody(s)).toBe('y\nb');
    const [conflict] = await s.engine.conflicts();
    expect(conflict).toMatchObject({
      table: 'notes',
      id: 'n1',
      mine: 'x\nb',
      theirs: 'y\nb',
      base: 'a\nb',
      editedBy: 'dev-1',
    });
    expect(s.engine.status()).toMatchObject({ conflicts: 1, pending: 0, failing: false });
    expect(await s.engine.unsynced()).toBe(1);
    expect((await s.engine.row('notes', 'n1'))?.body).toBe('x\nb');
    expect((await s.store.getQueue())[0]?.state).toBe('parked-conflict');
  });

  it('waits for the choice before sending later edits of a parked row', async () => {
    const s = await withNote('a\nb');
    await s.engine.update('notes', 'n1', { body: 'x\nb' });
    s.server.external('notes', 'n1', { body: 'y\nb' });
    await s.engine.syncNow();
    await s.engine.update('notes', 'n1', { body: 'x\nb more' });
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('y\nb');
    expect(await s.engine.unsynced()).toBe(2);
  });

  async function conflicted() {
    const s = await withNote('a\nb');
    await s.engine.update('notes', 'n1', { body: 'x\nb' });
    s.server.external('notes', 'n1', { body: 'y\nb' });
    await s.engine.syncNow();
    return s;
  }

  it('resolves with mine', async () => {
    const s = await conflicted();
    await s.engine.resolve('notes', 'n1', 'mine');
    expect(await s.engine.conflicts()).toEqual([]);
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('x\nb');
    expect(await s.engine.unsynced()).toBe(0);
  });

  it('resolves with theirs', async () => {
    const s = await conflicted();
    await s.engine.resolve('notes', 'n1', 'theirs');
    expect(await s.engine.unsynced()).toBe(0);
    expect(s.engine.status().conflicts).toBe(0);
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('y\nb');
    expect((await s.engine.row('notes', 'n1'))?.body).toBe('y\nb');
  });

  it('resolves with both: mine first, then theirs', async () => {
    const s = await conflicted();
    await s.engine.resolve('notes', 'n1', 'both');
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('x\ny\nb');
    expect(await s.engine.unsynced()).toBe(0);
  });

  it('parks again when the row moved on once more after the choice', async () => {
    const s = await conflicted();
    s.server.external('notes', 'n1', { body: 'z\nb' });
    await s.engine.resolve('notes', 'n1', 'mine');
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('z\nb');
    expect(await s.engine.conflicts()).toHaveLength(1);
  });

  it('never conflicts with its own earlier save, even one typed while it was on its way', async () => {
    const s = await withNote('one');
    await s.engine.update('notes', 'n1', { body: 'two' });
    const release = s.server.gateUpdates();
    const sync = s.engine.syncNow();
    await vi.waitFor(() => expect(s.server.state.gateHit).toBe(true));
    await s.engine.update('notes', 'n1', { body: 'two and more' });
    expect(await s.engine.unsynced()).toBe(2);
    release();
    await sync;
    expect(serverBody(s)).toBe('two and more');
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('re-creates a note that was deleted elsewhere, with what was typed', async () => {
    const s = await withNote('first', 'n1');
    const before = s.server.get('notes', 'n1');
    await s.engine.update('notes', 'n1', { body: 'typed after' });
    s.server.rows.notes.delete('n1');
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toMatchObject({
      body: 'typed after',
      created_at: before?.created_at,
    });
    expect(await s.engine.unsynced()).toBe(0);
  });
});

describe('failures', () => {
  it('goes offline on a network error and recovers with backoff', async () => {
    vi.useFakeTimers();
    const s = setup({ start: true });
    s.server.state.down = true;
    await s.engine.create('notes', { body: 'while offline' }, 'n1');
    await vi.advanceTimersByTimeAsync(400);
    expect(s.engine.status()).toMatchObject({ offline: true, pending: 1 });
    const attempts = s.server.log.length;

    await vi.advanceTimersByTimeAsync(1000);
    expect(s.server.log.length).toBe(attempts);
    s.server.state.down = false;
    await vi.advanceTimersByTimeAsync(3000);
    await vi.waitFor(() => expect(s.engine.status().pending).toBe(0));
    expect(s.engine.status().offline).toBe(false);
    expect(serverBody(s)).toBe('while offline');
    s.engine.stop();
  });

  it('backs off along the schedule and stops its timers on stop()', async () => {
    vi.useFakeTimers();
    const store = createMemoryStore();
    const server = createFakeServer();
    server.state.down = true;
    const engine = createSyncEngine({ store, remote: server.remote, backoff: [1000, 3000] });
    engine.start();
    await vi.advanceTimersByTimeAsync(10);
    const tries = () => server.log.filter((l) => l === 'pull').length;
    expect(tries()).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(tries()).toBe(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(tries()).toBe(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(tries()).toBe(3);
    engine.stop();
    await vi.advanceTimersByTimeAsync(20000);
    expect(tries()).toBe(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('treats a TypeError from fetch as offline', async () => {
    const s = setup();
    await s.engine.create('notes', { body: 'x' }, 'n1');
    s.server.failNext(new TypeError('Failed to fetch'));
    await s.engine.syncNow();
    expect(s.engine.status().offline).toBe(true);
  });

  it('parks what the server refuses for good and carries on', async () => {
    const s = setup();
    s.server.state.refuse.add('bad');
    await s.engine.create('notes', { body: 'refused' }, 'bad');
    await s.engine.create('notes', { body: 'fine' }, 'good');
    await s.engine.syncNow();
    expect(s.server.get('notes', 'good')?.body).toBe('fine');
    expect(s.server.get('notes', 'bad')).toBeNull();
    expect((await s.store.getQueue()).map((o) => o.state)).toEqual(['parked-failed']);
    expect(s.engine.status()).toMatchObject({ failing: true, pending: 0, offline: false });
    expect(await s.engine.unsynced()).toBe(1);
    expect((await s.engine.row('notes', 'bad'))?.body).toBe('refused');
  });

  it('counts transient failures and reports failing after three', async () => {
    const s = setup();
    await s.engine.create('notes', { body: 'x' }, 'n1');
    s.server.failNext(transientError(), 3);
    await s.engine.syncNow();
    await s.engine.syncNow();
    expect(s.engine.status().failing).toBe(false);
    await s.engine.syncNow();
    expect(s.engine.status()).toMatchObject({ failing: true, offline: false, pending: 1 });
    await s.engine.syncNow();
    expect(s.engine.status()).toMatchObject({ failing: false, pending: 0 });
    expect(serverBody(s)).toBe('x');
  });

  it('does not touch the network while told it is offline', async () => {
    const s = setup();
    s.engine.setOffline(true);
    await s.engine.create('notes', { body: 'x' }, 'n1');
    await s.engine.syncNow();
    expect(s.server.log).toEqual([]);
    expect(s.engine.status().offline).toBe(true);
    s.engine.setOffline(false);
    await s.engine.syncNow();
    expect(s.engine.status().offline).toBe(false);
    expect(serverBody(s)).toBe('x');
  });
});

describe('locking and notifications', () => {
  it('never runs a pull inside a push', async () => {
    const s = await withNote('one');
    s.server.log.length = 0;
    await s.engine.update('notes', 'n1', { body: 'two' });
    const release = s.server.gateUpdates();
    const sync = s.engine.syncNow();
    await vi.waitFor(() => expect(s.server.state.gateHit).toBe(true));
    const pulled = s.engine.pull();
    await new Promise((r) => setTimeout(r, 20));
    expect(s.server.log).not.toContain('pull');
    release();
    await Promise.all([sync, pulled]);
    const start = s.server.log.indexOf('update:start');
    const end = s.server.log.indexOf('update:end');
    expect(s.server.log.slice(start, end)).not.toContain('pull');
    expect(s.server.log).toContain('pull');
  });

  it('shares one lock with other tabs when given', async () => {
    const store = createMemoryStore();
    const server = createFakeServer();
    const held: string[] = [];
    const lock = async <T>(fn: () => Promise<T>) => {
      held.push('in');
      try {
        return await fn();
      } finally {
        held.push('out');
      }
    };
    const engine = createSyncEngine({ store, remote: server.remote, lock });
    await engine.syncNow();
    await engine.pull();
    expect(held).toEqual(['in', 'out', 'in', 'out']);
  });

  it('runs one sync at a time and follows up once', async () => {
    const s = setup();
    await s.engine.create('notes', { body: 'a' }, 'n1');
    const all = [s.engine.syncNow(), s.engine.syncNow(), s.engine.syncNow()];
    await Promise.all(all);
    expect(s.server.log.filter((l) => l === 'insert')).toHaveLength(1);
    // one round plus the one follow-up, each reading the three tables
    expect(s.server.log.filter((l) => l === 'pull').length).toBeLessThanOrEqual(6);
  });

  it('notifies subscribers about writes, pulls and sync results, and lets them go', async () => {
    const s = setup();
    const seen = vi.fn();
    const off = s.engine.subscribe(seen);
    await s.engine.create('notes', { body: 'a' }, 'n1');
    expect(seen).toHaveBeenCalled();
    seen.mockClear();
    await s.engine.syncNow();
    expect(seen).toHaveBeenCalled();
    off();
    seen.mockClear();
    await s.engine.update('notes', 'n1', { body: 'b' });
    expect(seen).not.toHaveBeenCalled();
  });

  it('tells other tabs and hears from them', async () => {
    const store = createMemoryStore();
    const server = createFakeServer();
    let heard: () => void = () => {};
    const post = vi.fn();
    const engine = createSyncEngine({
      store,
      remote: server.remote,
      broadcast: {
        post,
        listen: (fn) => {
          heard = fn;
          return () => {};
        },
      },
    });
    server.state.down = true;
    engine.start();
    await vi.waitFor(() => expect(engine.status().offline).toBe(true));
    await engine.create('notes', { body: 'a' }, 'n1');
    expect(post).toHaveBeenCalled();
    const seen = vi.fn();
    engine.subscribe(seen);
    await store.enqueue({
      table: 'notes',
      id: 'n2',
      kind: 'delete',
      patch: {},
      baseUpdatedAt: null,
      baseBody: null,
      at: 'x',
    });
    heard();
    await vi.waitFor(() => expect(seen).toHaveBeenCalled());
    await vi.waitFor(() => expect(engine.status().pending).toBe(2));
    engine.stop();
  });

  it('removes deleted rows from the parked and conflict records', async () => {
    const s = await withNote('a\nb');
    await s.engine.update('notes', 'n1', { body: 'x\nb' });
    s.server.external('notes', 'n1', { body: 'y\nb' });
    await s.engine.syncNow();
    await s.engine.remove('notes', 'n1');
    expect(await s.engine.conflicts()).toEqual([]);
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toBeNull();
    expect(await s.engine.unsynced()).toBe(0);
  });
});
