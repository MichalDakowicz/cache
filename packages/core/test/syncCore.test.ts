import { describe, expect, it } from 'vitest';
import { coalesce, type NewOp } from '../src/sync/coalesce';
import { diffLines } from '../src/sync/diff';
import { createMemoryStore } from '../src/sync/memoryStore';
import { merge3 } from '../src/sync/merge3';
import type { QueuedOp, ServerRow } from '../src/sync/types';
import { applyQueue } from '../src/sync/view';

const op = (over: Partial<NewOp> & Pick<NewOp, 'kind'>): NewOp => ({
  table: 'notes',
  id: 'n1',
  patch: {},
  baseUpdatedAt: 'u1',
  baseBody: null,
  at: '2026-11-11T10:00:00.000Z',
  ...over,
});

describe('coalescing', () => {
  it('merges an update into the ready update before it, keeping the earliest base', async () => {
    const store = createMemoryStore();
    await store.enqueue(op({ kind: 'update', patch: { body: 'a', title: 'a' }, baseBody: 'x' }));
    const merged = await store.enqueue(
      op({
        kind: 'update',
        patch: { body: 'ab' },
        baseUpdatedAt: 'u2',
        baseBody: 'a',
        at: 'later',
      }),
    );
    const queue = await store.getQueue();
    expect(queue).toHaveLength(1);
    expect(merged.patch).toEqual({ body: 'ab', title: 'a' });
    expect(queue[0]).toMatchObject({ baseUpdatedAt: 'u1', baseBody: 'x', at: 'later' });
  });

  it('takes the later base body when the earlier update was metadata only', async () => {
    const store = createMemoryStore();
    await store.enqueue(op({ kind: 'update', patch: { pinned: true } }));
    await store.enqueue(op({ kind: 'update', patch: { body: 'b' }, baseBody: 'a' }));
    const [only] = await store.getQueue();
    expect(only).toMatchObject({ patch: { pinned: true, body: 'b' }, baseBody: 'a' });
  });

  it('folds an update into a ready create', async () => {
    const store = createMemoryStore();
    await store.enqueue(op({ kind: 'create', patch: { body: 'a' }, baseUpdatedAt: null }));
    await store.enqueue(op({ kind: 'update', patch: { body: 'ab', pinned: true } }));
    const queue = await store.getQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ kind: 'create', patch: { body: 'ab', pinned: true } });
  });

  it('cancels a ready create when the row is deleted', async () => {
    const store = createMemoryStore();
    await store.enqueue(op({ kind: 'create', patch: { body: 'a' }, baseUpdatedAt: null }));
    await store.enqueue(op({ kind: 'update', patch: { body: 'ab' } }));
    const result = await store.enqueue(op({ kind: 'delete' }));
    expect(await store.getQueue()).toEqual([]);
    expect(result.seq).toBe(0);
  });

  it('replaces ready updates with the delete', async () => {
    const store = createMemoryStore();
    await store.enqueue(op({ kind: 'update', patch: { pinned: true } }));
    await store.enqueue(op({ kind: 'delete' }));
    expect((await store.getQueue()).map((o) => o.kind)).toEqual(['delete']);
  });

  it('never touches the op being pushed or a parked op', async () => {
    const store = createMemoryStore();
    const busy = await store.enqueue(op({ kind: 'update', patch: { body: 'a' }, baseBody: 'x' }));
    await store.enqueue(op({ kind: 'update', patch: { body: 'ab' }, baseBody: 'x' }), {
      busySeq: busy.seq,
    });
    expect(await store.getQueue()).toHaveLength(2);

    const parked: QueuedOp = { ...busy, state: 'parked-conflict' };
    await store.updateOp(parked);
    await store.removeOp((await store.getQueue())[1]?.seq ?? 0);
    await store.enqueue(op({ kind: 'update', patch: { body: 'abc' }, baseBody: 'x' }));
    const queue = await store.getQueue();
    expect(queue).toHaveLength(2);
    expect(queue[0]?.patch).toEqual({ body: 'a' });
  });

  it('does not mix rows or tables', () => {
    const plan = coalesce(
      [{ ...op({ kind: 'update' }), seq: 1, id: 'other' }],
      op({ kind: 'update', patch: { pinned: true } }),
    );
    expect(plan.append).not.toBeNull();
    expect(plan.replace).toBeNull();
  });
});

describe('applyQueue', () => {
  const row = (id: string, body: string): ServerRow => ({
    id,
    body,
    title: body,
    pinned: false,
    updated_at: 'u1',
    note_tags: [],
  });
  const queued = (o: Partial<QueuedOp> & Pick<QueuedOp, 'kind'>, seq = 1): QueuedOp => ({
    seq,
    table: 'notes',
    id: 'n1',
    patch: {},
    baseUpdatedAt: null,
    baseBody: null,
    at: 'now',
    ...o,
  });

  it('shows the snapshot untouched when the queue is empty', () => {
    const view = applyQueue([row('n1', 'a')], [], 'notes');
    expect(view).toEqual([
      {
        ...row('n1', 'a'),
        pending: false,
        base: { updatedAt: 'u1', body: 'a' },
        snapshot: { updatedAt: 'u1', body: 'a', editedBy: null },
      },
    ]);
  });

  it('creates rows with defaults, derived tags and the pending flag', () => {
    const [created] = applyQueue(
      [],
      [queued({ kind: 'create', id: 'new', patch: { body: 'hi #x', title: 'hi #x' } })],
      'notes',
    );
    expect(created).toMatchObject({
      id: 'new',
      pending: true,
      pinned: false,
      tint: null,
      trashed_at: null,
      created_at: 'now',
      updated_at: 'now',
      edited_by: null,
      note_tags: [{ tags: { name: 'x' } }],
    });
  });

  it('gives a doc its own defaults and doc_tags', () => {
    const [created] = applyQueue(
      [],
      [queued({ kind: 'create', table: 'docs', id: 'd', patch: { body: '#a' } })],
      'docs',
    );
    expect(created).toMatchObject({ from_note_id: null, doc_tags: [{ tags: { name: 'a' } }] });
    expect(created).not.toHaveProperty('pinned');
  });

  it('applies updates, moving updated_at only for content edits', () => {
    const view = applyQueue(
      [row('n1', 'a'), row('n2', 'b')],
      [
        queued({ kind: 'update', patch: { body: 'a #t' }, at: 'edit' }, 1),
        queued({ kind: 'update', id: 'n2', patch: { pinned: true }, at: 'pin' }, 2),
      ],
      'notes',
    );
    expect(view[0]).toMatchObject({ body: 'a #t', updated_at: 'edit', pending: true });
    expect(view[0]?.note_tags).toEqual([{ tags: { name: 't' } }]);
    expect(view[1]).toMatchObject({ pinned: true, updated_at: 'u1', pending: true });
  });

  it('removes deleted rows, keeps parked edits visible and ignores other tables', () => {
    const view = applyQueue(
      [row('n1', 'a'), row('n2', 'b')],
      [
        queued({ kind: 'delete', id: 'n2' }, 1),
        queued({ kind: 'update', patch: { body: 'mine' }, state: 'parked-conflict' }, 2),
        queued({ kind: 'delete', table: 'docs' }, 3),
      ],
      'notes',
    );
    expect(view.map((r) => r.id)).toEqual(['n1']);
    expect(view[0]?.body).toBe('mine');
  });
});

describe('diffLines', () => {
  it('marks same, mine and theirs lines, mine first in a replaced block', () => {
    expect(diffLines('a\nb\nc', 'a\nx\ny\nc')).toEqual([
      { kind: 'same', text: 'a' },
      { kind: 'mine', text: 'b' },
      { kind: 'theirs', text: 'x' },
      { kind: 'theirs', text: 'y' },
      { kind: 'same', text: 'c' },
    ]);
  });

  it('handles pure insertions and deletions', () => {
    expect(diffLines('a\nc', 'a\nb\nc').filter((l) => l.kind !== 'same')).toEqual([
      { kind: 'theirs', text: 'b' },
    ]);
    expect(diffLines('a\nb\nc', 'a\nc').filter((l) => l.kind !== 'same')).toEqual([
      { kind: 'mine', text: 'b' },
    ]);
    expect(diffLines('same', 'same')).toEqual([{ kind: 'same', text: 'same' }]);
  });

  it('keeps every line of both sides, in order', () => {
    const a = Array.from({ length: 40 }, (_, i) => `line ${(i * 7) % 13}`).join('\n');
    const b = Array.from({ length: 35 }, (_, i) => `line ${(i * 5) % 11}`).join('\n');
    const d = diffLines(a, b);
    expect(d.filter((l) => l.kind !== 'theirs').map((l) => l.text)).toEqual(a.split('\n'));
    expect(d.filter((l) => l.kind !== 'mine').map((l) => l.text)).toEqual(b.split('\n'));
  });

  it('diffs two 5,000-line docs with a few changes well under 100 ms', () => {
    const base = Array.from({ length: 5000 }, (_, i) => `line number ${i}`);
    const other = [...base];
    other[3] = 'changed early';
    other.splice(2500, 2, 'x', 'y', 'z');
    other[4990] = 'changed late';
    base[0] = 'first differs';
    const t0 = performance.now();
    const d = diffLines(base.join('\n'), other.join('\n'));
    expect(performance.now() - t0).toBeLessThan(100);
    expect(d.filter((l) => l.kind !== 'same').length).toBeGreaterThan(0);
    expect(d.filter((l) => l.kind !== 'theirs').map((l) => l.text)).toEqual(base);
  });

  it('falls back to one replaced block when the docs are wholly different', () => {
    const a = Array.from({ length: 4000 }, (_, i) => `a${i}`).join('\n');
    const b = Array.from({ length: 4000 }, (_, i) => `b${i}`).join('\n');
    const d = diffLines(a, b);
    expect(d.filter((l) => l.kind === 'mine')).toHaveLength(4000);
    expect(d.filter((l) => l.kind === 'theirs')).toHaveLength(4000);
  });
});

describe('merge3', () => {
  it('combines changes in different places', () => {
    expect(merge3('a\nb\nc\nd', 'A\nb\nc\nd', 'a\nb\nc\nD')).toEqual({
      clean: true,
      text: 'A\nb\nc\nD',
    });
  });

  it('combines edits on neighbouring lines', () => {
    expect(merge3('a\nb\nc', 'a\nB\nc', 'a\nb\nC')).toEqual({ clean: true, text: 'a\nB\nC' });
  });

  it('takes an identical change once', () => {
    expect(merge3('a\nb', 'a\nX', 'a\nX')).toEqual({ clean: true, text: 'a\nX' });
    expect(merge3('a\nb\nc\nd', 'a\nX\nc\nd', 'a\nX\nc\nD')).toEqual({
      clean: true,
      text: 'a\nX\nc\nD',
    });
  });

  it('keeps both versions of a clash, mine first', () => {
    expect(merge3('a\nb\nc', 'a\nmine\nc', 'a\ntheirs\nc')).toEqual({
      clean: false,
      text: 'a\nmine\ntheirs\nc',
    });
  });

  it('treats two inserts at the same point as a clash and an insert beside an edit as clean', () => {
    expect(merge3('a\nc', 'a\nm\nc', 'a\nt\nc').clean).toBe(false);
    expect(merge3('a\nb\nc', 'a\nm\nb\nc', 'a\nB\nc')).toEqual({ clean: true, text: 'a\nm\nB\nc' });
  });

  it('keeps a trailing newline both sides have', () => {
    expect(merge3('a\nb\n', 'A\nb\n', 'a\nb\nc\n')).toEqual({ clean: true, text: 'A\nb\nc\n' });
  });

  it('copes with an empty base', () => {
    expect(merge3('', 'mine', 'theirs')).toEqual({ clean: false, text: 'mine\ntheirs' });
    expect(merge3('', 'same', 'same')).toEqual({ clean: true, text: 'same' });
    expect(merge3('', 'new', '')).toEqual({ clean: true, text: 'new' });
  });

  it('shortcuts when one side did not change', () => {
    expect(merge3('x', 'x', 'y')).toEqual({ clean: true, text: 'y' });
    expect(merge3('x', 'y', 'x')).toEqual({ clean: true, text: 'y' });
  });

  it('merges long documents quickly', () => {
    const base = Array.from({ length: 5000 }, (_, i) => `line ${i}`);
    const mine = [...base];
    const theirs = [...base];
    mine[10] = 'mine';
    theirs[4000] = 'theirs';
    const t0 = performance.now();
    const r = merge3(base.join('\n'), mine.join('\n'), theirs.join('\n'));
    expect(performance.now() - t0).toBeLessThan(200);
    expect(r.clean).toBe(true);
    expect(r.text.split('\n')[10]).toBe('mine');
    expect(r.text.split('\n')[4000]).toBe('theirs');
  });
});
