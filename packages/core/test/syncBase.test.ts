import { describe, expect, it, vi } from 'vitest';
import { coalesce } from '../src/sync/coalesce';
import type { NewOp } from '../src/sync/coalesce';
import { compareInstants } from '../src/sync/instant';
import { newerBase } from '../src/sync/lastOwn';
import { createMemoryStore } from '../src/sync/memoryStore';
import type { QueuedOp } from '../src/sync/types';
import { applyQueue } from '../src/sync/view';
import { harnessWithNote } from './syncFake';

type Harness = Awaited<ReturnType<typeof harnessWithNote>>;

const serverBody = (s: Harness) => s.server.get('notes', 'n1')?.body;

/** What an open editor holds: the base the engine handed out with the row. */
async function editorBase(s: Harness) {
  const base = (await s.engine.row('notes', 'n1'))?.base;
  if (!base) throw new Error('no base');
  return base;
}

describe('the base comes from the editor', () => {
  it('turns an overwrite after a pull of another device into a conflict', async () => {
    const s = await harnessWithNote('a\nb');
    const base = await editorBase(s);
    s.server.external('notes', 'n1', { body: 'x\nb' }, 'dev-1');
    await s.engine.pull();
    await s.engine.update('notes', 'n1', { body: 'y\nb' }, { base });
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('x\nb');
    expect(await s.engine.conflicts()).toHaveLength(1);
  });

  it('merges an edit made on the older version with the pulled one', async () => {
    const s = await harnessWithNote('a\nb\nc');
    const base = await editorBase(s);
    s.server.external('notes', 'n1', { body: 'a\nb\nC' });
    await s.engine.pull();
    await s.engine.update('notes', 'n1', { body: 'A\nb\nc' }, { base });
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('A\nb\nC');
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('keeps the merged lines when the next save is typed on the text from before the merge', async () => {
    const s = await harnessWithNote('a\nb\nc\nd');
    const base = await editorBase(s);
    await s.engine.update('notes', 'n1', { body: 'A\nb\nc\nd' }, { base });
    s.server.external('notes', 'n1', { body: 'a\nb\nc\nD' });
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('A\nb\nc\nD');

    await s.engine.update('notes', 'n1', { body: 'A!\nb\nc\nd' }, { base });
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('A!\nb\nc\nD');
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('never conflicts with its own earlier save, even on a stale editor base', async () => {
    const s = await harnessWithNote('one');
    const base = await editorBase(s);
    await s.engine.update('notes', 'n1', { body: 'one two' }, { base });
    await s.engine.syncNow();
    await s.engine.update('notes', 'n1', { body: 'one two three' }, { base });
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('one two three');
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('prefers the editor base once it is newer than the last landed save', async () => {
    const s = await harnessWithNote('one');
    const stale = await editorBase(s);
    await s.engine.update('notes', 'n1', { body: 'two' }, { base: stale });
    await s.engine.syncNow();
    s.server.external('notes', 'n1', { body: 'three' });
    await s.engine.pull();
    const fresh = await editorBase(s);
    expect(fresh.body).toBe('three');
    await s.engine.update('notes', 'n1', { body: 'three!' }, { base: fresh });
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('three!');
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('keeps a version an editor adopted, so a stale base passed later cannot cause a conflict', async () => {
    const s = await harnessWithNote('a\nb\nc');
    const stale = await editorBase(s);
    s.server.external('notes', 'n1', { body: 'a\nB\nc' }, 'dev-1');
    await s.engine.pull();
    const swapped = await editorBase(s);
    await s.engine.adoptBase('notes', 'n1', swapped);
    // the editor shows the swapped text; the next render hands the old base again
    await s.engine.update('notes', 'n1', { body: 'a\nB!\nc' }, { base: stale });
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('a\nB!\nc');
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('never moves the remembered version back to an older one', async () => {
    const s = await harnessWithNote('one');
    const stale = await editorBase(s);
    s.server.external('notes', 'n1', { body: 'two' });
    await s.engine.pull();
    const fresh = await editorBase(s);
    await s.engine.adoptBase('notes', 'n1', fresh);
    await s.engine.adoptBase('notes', 'n1', stale);
    await s.engine.update('notes', 'n1', { body: 'two!' }, { base: stale });
    await s.engine.syncNow();
    expect(serverBody(s)).toBe('two!');
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('orders stamps below a millisecond and prefers our own record on a tie', () => {
    const early = '2026-11-11T10:00:00.000002+00:00';
    const late = '2026-11-11T10:00:00.000010+00:00';
    expect(compareInstants(early, late)).toBeLessThan(0);
    expect(
      compareInstants('2026-11-11T10:00:01+00:00', '2026-11-11T10:00:00.999999+00:00'),
    ).toBeGreaterThan(0);
    const editor = { updatedAt: early, body: 'editor' };
    const own = { updatedAt: early, body: 'own' };
    expect(newerBase(editor, own)).toBe(own);
    expect(newerBase(editor, undefined)).toBe(editor);
    expect(newerBase(undefined, undefined)).toBeUndefined();
  });
});

describe('ViewRow.base', () => {
  const snap = { id: 'n1', title: '', body: 'on server', updated_at: 'u1' };
  const onServer = { updatedAt: 'u1', body: 'on server' };
  const op = (over: Partial<QueuedOp>): QueuedOp => ({
    seq: 1,
    table: 'notes',
    id: 'n1',
    kind: 'update',
    patch: { body: 'typed' },
    baseUpdatedAt: 'u0',
    baseBody: 'older',
    at: 'a1',
    ...over,
  });

  it('is the snapshot when nothing is queued or only metadata is', () => {
    expect(applyQueue([snap], [], 'notes')[0]?.base).toEqual(onServer);
    const pinned = op({ patch: { pinned: true } });
    expect(applyQueue([snap], [pinned], 'notes')[0]?.base).toEqual(onServer);
  });

  it('is the earliest queued text edit, parked or not', () => {
    const first = op({ state: 'parked-conflict' });
    const later = op({ seq: 2, baseUpdatedAt: 'u1', baseBody: 'on server', at: 'a2' });
    expect(applyQueue([snap], [first, later], 'notes')[0]?.base).toEqual({
      updatedAt: 'u0',
      body: 'older',
    });
  });

  it('is null for a row that only exists as a queued create', () => {
    const create = op({ kind: 'create', baseUpdatedAt: null, baseBody: null });
    expect(applyQueue([], [create], 'notes')[0]?.base).toBeNull();
  });
});

describe('a create that was sent', () => {
  const op = (kind: QueuedOp['kind'], sent?: boolean): NewOp => ({
    table: 'notes',
    id: 'n1',
    kind,
    patch: kind === 'delete' ? {} : { body: 'a' },
    baseUpdatedAt: null,
    baseBody: null,
    at: 'x',
    ...(sent ? { sent } : {}),
  });

  it('is not folded into and not cancelled by a delete', async () => {
    const store = createMemoryStore();
    await store.enqueue(op('create', true));
    await store.enqueue(op('update'));
    expect((await store.getQueue()).map((o) => o.kind)).toEqual(['create', 'update']);
    await store.enqueue(op('delete'));
    expect((await store.getQueue()).map((o) => o.kind)).toEqual(['create', 'delete']);
  });

  it('is still cancelled by a delete when it was not sent', () => {
    const queued: QueuedOp = { ...op('create'), seq: 1 };
    expect(coalesce([queued], op('delete')).append).toBeNull();
  });

  it('takes the stamp along with the text when the earlier update was metadata only', async () => {
    const store = createMemoryStore();
    await store.enqueue({ ...op('update'), patch: { pinned: true }, baseUpdatedAt: 'u1' });
    await store.enqueue({ ...op('update'), baseUpdatedAt: 'u2', baseBody: 'a' });
    expect((await store.getQueue())[0]).toMatchObject({ baseUpdatedAt: 'u2', baseBody: 'a' });
  });
});

describe('resolve uses the latest typing', () => {
  async function conflictedWithLaterTyping() {
    const s = await harnessWithNote('a\nb');
    await s.engine.update('notes', 'n1', { body: 'x\nb' });
    s.server.external('notes', 'n1', { body: 'y\nb' });
    await s.engine.syncNow();
    expect(await s.engine.conflicts()).toHaveLength(1);
    await s.engine.update('notes', 'n1', { body: 'x\nb more' });
    await s.engine.update('notes', 'n1', { pinned: true });
    await s.engine.update('notes', 'n1', { body: 'x\nb more still' });
    return s;
  }

  it('theirs: shows their text, drops all typing, still applies the folded pin', async () => {
    const s = await conflictedWithLaterTyping();
    expect(await s.engine.resolve('notes', 'n1', 'theirs')).toBe('y\nb');
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toMatchObject({ body: 'y\nb', pinned: true });
    expect(await s.engine.unsynced()).toBe(0);
    expect((await s.engine.row('notes', 'n1'))?.body).toBe('y\nb');
  });

  it('mine: sends the newest typing, not the text of the clash', async () => {
    const s = await conflictedWithLaterTyping();
    expect(await s.engine.resolve('notes', 'n1', 'mine')).toBe('x\nb more still');
    expect(await s.engine.unsynced()).toBe(1);
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toMatchObject({ body: 'x\nb more still', pinned: true });
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('both: merges the newest typing with theirs', async () => {
    const s = await conflictedWithLaterTyping();
    const merged = 'x\nb more still\ny\nb';
    expect(await s.engine.resolve('notes', 'n1', 'both')).toBe(merged);
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toMatchObject({ body: merged, pinned: true });
    expect(await s.engine.unsynced()).toBe(0);
  });

  it('body: sends the exact picked text, keeping the folded pin', async () => {
    const s = await conflictedWithLaterTyping();
    expect(await s.engine.resolve('notes', 'n1', { body: 'x\ny\nb' })).toBe('x\ny\nb');
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toMatchObject({ body: 'x\ny\nb', pinned: true });
    expect(await s.engine.unsynced()).toBe(0);
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('parks with the text typed meanwhile, not the text that was sent', async () => {
    const s = await harnessWithNote('a\nb');
    await s.engine.update('notes', 'n1', { body: 'x\nb' });
    s.server.external('notes', 'n1', { body: 'y\nb' });
    const release = s.server.gateUpdates();
    const sync = s.engine.syncNow();
    await vi.waitFor(() => expect(s.server.state.gateHit).toBe(true));
    // another tab folded more typing into the op while it was on its way
    const [sending] = await s.store.getQueue();
    if (!sending) throw new Error('nothing is being sent');
    await s.store.updateOp({ ...sending, patch: { ...sending.patch, body: 'x\nb!' } });
    release();
    await sync;
    const [conflict] = await s.engine.conflicts();
    expect(conflict?.mine).toBe('x\nb!');
  });

  it('answers null when the row is gone', async () => {
    const s = await harnessWithNote('a\nb');
    expect(await s.engine.resolve('notes', 'ghost', 'mine')).toBeNull();
  });
});
