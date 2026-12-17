import { createMemoryStore, type LocalStore, type NewOp, type SyncConflict } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { openSqliteStore } from './store';
import { openNodeDriver } from './testDriver';

const stores: [string, () => Promise<LocalStore>][] = [
  ['memory store', async () => createMemoryStore()],
  ['SQLite store', async () => openSqliteStore(openNodeDriver())],
];

const op = (over: Partial<NewOp> & Pick<NewOp, 'kind'>): NewOp => ({
  table: 'notes',
  id: 'n1',
  patch: {},
  baseUpdatedAt: 'u1',
  baseBody: null,
  at: 'now',
  origin: 'tab',
  ...over,
});

const conflict = (over: Partial<SyncConflict> = {}): SyncConflict => ({
  table: 'notes',
  id: 'n1',
  mine: 'mine',
  theirs: 'theirs',
  base: 'base',
  theirsUpdatedAt: 'u2',
  editedBy: null,
  mineOffline: false,
  at: 't',
  ...over,
});

describe.each(stores)('the %s keeps the contract', (_name, open) => {
  it('round-trips rows, replaces a snapshot and deletes rows', async () => {
    const store = await open();
    await store.putRows('notes', [
      { id: 'a', updated_at: 'u1', body: 'one' },
      { id: 'b', updated_at: 'u1', body: 'two' },
    ]);
    expect(await store.getRow('notes', 'a')).toMatchObject({ body: 'one' });
    expect(await store.getRow('docs', 'a')).toBeNull();
    await store.putRows('notes', [{ id: 'a', updated_at: 'u2', body: 'one!' }]);
    expect(await store.getRow('notes', 'a')).toMatchObject({ body: 'one!' });
    await store.deleteRows('notes', ['a']);
    expect((await store.getRows('notes')).map((r) => r.id)).toEqual(['b']);
    await store.replaceRows('notes', [{ id: 'c', updated_at: 'u2', body: 'three' }]);
    expect((await store.getRows('notes')).map((r) => r.id)).toEqual(['c']);
    expect(await store.getRows('docs')).toEqual([]);
  });

  it('keeps the last of two rows with the same id when a snapshot is replaced', async () => {
    const store = await open();
    await store.replaceRows('notes', [
      { id: 'a', updated_at: 'u1', body: 'first' },
      { id: 'a', updated_at: 'u2', body: 'last' },
    ]);
    expect(await store.getRows('notes')).toHaveLength(1);
    expect(await store.getRow('notes', 'a')).toMatchObject({ body: 'last' });
  });

  it('numbers ops in order and coalesces on enqueue', async () => {
    const store = await open();
    const first = await store.enqueue(op({ kind: 'update', patch: { body: 'a' }, baseBody: 'x' }));
    const folded = await store.enqueue(
      op({ kind: 'update', patch: { body: 'ab' }, baseUpdatedAt: 'u2', baseBody: 'a' }),
    );
    expect(folded.seq).toBe(first.seq);
    expect(await store.getQueue()).toHaveLength(1);
    expect((await store.getQueue())[0]).toMatchObject({
      patch: { body: 'ab' },
      baseUpdatedAt: 'u1',
      baseBody: 'x',
    });
    const other = await store.enqueue(op({ kind: 'create', id: 'n2', patch: { body: 'z' } }));
    expect(other.seq).toBeGreaterThan(first.seq);
    await store.enqueue(op({ kind: 'update', id: 'n2', patch: { pinned: true } }));
    expect((await store.getQueue())[1]?.patch).toEqual({ body: 'z', pinned: true });
    const gone = await store.enqueue(op({ kind: 'delete', id: 'n2' }));
    expect(gone.seq).toBe(0);
    expect((await store.getQueue()).map((o) => o.id)).toEqual(['n1']);
  });

  it('never reuses the seq of an op that was removed', async () => {
    const store = await open();
    const first = await store.enqueue(op({ kind: 'create', id: 'a', patch: { body: 'a' } }));
    await store.removeOp(first.seq);
    const second = await store.enqueue(op({ kind: 'create', id: 'b', patch: { body: 'b' } }));
    expect(second.seq).toBeGreaterThan(first.seq);
  });

  it('appends behind the op being pushed and updates or removes ops', async () => {
    const store = await open();
    const busy = await store.enqueue(op({ kind: 'update', patch: { body: 'a' } }));
    await store.enqueue(op({ kind: 'update', patch: { body: 'b' } }), { busySeq: busy.seq });
    expect(await store.getQueue()).toHaveLength(2);
    await store.updateOp({ ...busy, state: 'parked-failed' });
    expect((await store.getQueue())[0]?.state).toBe('parked-failed');
    await store.removeOp(busy.seq);
    await store.updateOp({ ...busy, attempts: 9 });
    expect(await store.getQueue()).toHaveLength(1);
  });

  it('applies a queue step in one go: drop, overwrite, append and the conflict', async () => {
    const store = await open();
    const a = await store.enqueue(op({ kind: 'update', id: 'a', patch: { body: 'a' } }));
    const b = await store.enqueue(op({ kind: 'update', id: 'b', patch: { body: 'b' } }));
    await store.putConflict(conflict({ id: 'gone' }));
    let seen: number[] = [];
    const stored = await store.mutateQueue((queue) => {
      seen = queue.map((q) => q.seq);
      return {
        remove: [a.seq],
        put: [{ ...b, state: 'parked-conflict' }],
        append: [op({ kind: 'update', id: 'c', patch: { body: 'c' } })],
        putConflict: conflict({ id: 'b' }),
        removeConflict: { table: 'notes', id: 'gone' },
      };
    });
    expect(seen).toEqual([a.seq, b.seq]);
    expect(stored).toHaveLength(1);
    const queue = await store.getQueue();
    expect(queue.map((q) => q.id)).toEqual(['b', 'c']);
    expect(queue[0]?.state).toBe('parked-conflict');
    expect(queue[1]?.seq).toBe(stored[0]?.seq);
    expect((await store.getConflicts()).map((c) => c.id)).toEqual(['b']);
  });

  it('keeps conflicts and meta', async () => {
    const store = await open();
    await store.putConflict(conflict({ table: 'docs', id: 'd' }));
    await store.putConflict(conflict({ table: 'docs', id: 'd', mine: 'newer' }));
    expect(await store.getConflicts()).toHaveLength(1);
    expect((await store.getConflicts())[0]?.mine).toBe('newer');
    await store.removeConflict('docs', 'd');
    expect(await store.getConflicts()).toEqual([]);
    await store.setMeta('lastSyncedAt', '2026-11-11');
    await store.setMeta('obj', { a: [1, 2], b: null });
    await store.setMeta('pull:notes', 1);
    expect(await store.getMeta<string>('lastSyncedAt')).toBe('2026-11-11');
    expect(await store.getMeta('obj')).toEqual({ a: [1, 2], b: null });
    expect(await store.getMeta('missing')).toBeUndefined();
    expect((await store.metaKeys('pull:')).sort()).toEqual(['pull:notes']);
    expect((await store.metaKeys('')).sort()).toEqual(['lastSyncedAt', 'obj', 'pull:notes']);
    await store.deleteMeta('obj');
    expect(await store.getMeta('obj')).toBeUndefined();
  });

  it('keeps the secrets copy as ciphertext rows and the wrapped key', async () => {
    const store = await open();
    expect(await store.getKeyWrap()).toBeNull();
    const wrap = {
      wrapped_key: '\\x01',
      nonce: '\\x02',
      kdf_salt: '\\x03',
      kdf_params: { m: 1, t: 1, p: 1, dkLen: 32 },
    };
    await store.setKeyWrap(wrap);
    await store.setKeyWrap({ ...wrap, nonce: '\\x04' });
    expect(await store.getKeyWrap()).toEqual({ ...wrap, nonce: '\\x04' });
    const row = (id: string) => ({
      table: 'vault_items' as const,
      id,
      ciphertext: 'c',
      nonce: 'n',
      created_at: 't',
    });
    await store.writeSecretRows('vault_items', [row('a'), row('b')], []);
    await store.writeSecretRows('vault_items', [{ ...row('a'), ciphertext: 'c2' }], ['b']);
    expect(await store.getSecretRows('vault_items')).toEqual([{ ...row('a'), ciphertext: 'c2' }]);
    expect(await store.getSecretRows('env_files')).toEqual([]);
  });

  it('keeps workspaces apart from notes, and rows that have no workspace_id', async () => {
    const store = await open();
    // a row saved before workspaces existed has no workspace_id; it stays as it is until a pull
    await store.putRows('notes', [{ id: 'old', updated_at: 'u1', body: 'saved before' }]);
    await store.putRows('notes', [{ id: 'new', updated_at: 'u1', workspace_id: 'w1', body: 'x' }]);
    await store.putRows('workspaces', [
      { id: 'w0', updated_at: 'u1', name: 'Main', is_main: true, deleted_at: null },
      { id: 'w1', updated_at: 'u1', name: '', is_main: false, deleted_at: null },
    ]);
    expect(await store.getRow('notes', 'old')).not.toHaveProperty('workspace_id');
    expect(await store.getRow('notes', 'new')).toMatchObject({ workspace_id: 'w1' });
    expect((await store.getRows('workspaces')).map((r) => r.id).sort()).toEqual(['w0', 'w1']);
    expect(await store.getRow('workspaces', 'w1')).toMatchObject({ name: '' });
    expect(await store.getRow('docs', 'w1')).toBeNull();
    await store.replaceRows('workspaces', [{ id: 'w2', updated_at: 'u2', name: 'Two' }]);
    expect((await store.getRows('workspaces')).map((r) => r.id)).toEqual(['w2']);
    expect(await store.getRows('notes')).toHaveLength(2);
    await store.enqueue(
      op({ table: 'workspaces', id: 'w2', kind: 'update', patch: { name: 'Renamed' } }),
    );
    expect((await store.getQueue())[0]).toMatchObject({ table: 'workspaces', id: 'w2' });
  });

  it('keeps folders in their own table, and rows saved before folders have no folder_id', async () => {
    const store = await open();
    await store.putRows('notes', [{ id: 'old', updated_at: 'u1', body: 'before folders' }]);
    await store.putRows('notes', [{ id: 'in', updated_at: 'u1', folder_id: 'f1', body: 'x' }]);
    await store.putRows('folders', [
      { id: 'f1', updated_at: 'u1', workspace_id: 'w0', parent_id: null, name: 'Maths' },
    ]);
    expect(await store.getRow('notes', 'old')).not.toHaveProperty('folder_id');
    expect(await store.getRow('notes', 'in')).toMatchObject({ folder_id: 'f1' });
    expect((await store.getRows('folders')).map((r) => r.id)).toEqual(['f1']);
    expect(await store.getRow('workspaces', 'f1')).toBeNull();
    await store.enqueue(
      op({ table: 'folders', id: 'f1', kind: 'update', patch: { name: 'Math' } }),
    );
    expect((await store.getQueue())[0]).toMatchObject({ table: 'folders', id: 'f1' });
  });

  it('keeps vectors per item and clears them', async () => {
    const store = await open();
    const piece = (chunk: number) => ({
      table: 'notes' as const,
      id: 'n1',
      chunk,
      heading: 'h',
      content: `c${chunk}`,
      vector: new Float32Array([0.5, -1.25, chunk]),
    });
    const item = { table: 'notes' as const, id: 'n1', hash: 'h1', model: 'm', pieces: 2 };
    await store.writePieces('notes', 'n1', item, [piece(0), piece(1)]);
    await store.writePieces('notes', 'n1', { ...item, pieces: 1 }, [piece(0)]);
    expect(await store.getPieceItems()).toEqual([{ ...item, pieces: 1 }]);
    const pieces = await store.getPieces();
    expect(pieces).toHaveLength(1);
    expect(Array.from(pieces[0]!.vector)).toEqual([0.5, -1.25, 0]);
    await store.writePieces('notes', 'n1', null, []);
    expect(await store.getPieceItems()).toEqual([]);
    await store.writePieces('notes', 'n2', { ...item, id: 'n2' }, [{ ...piece(0), id: 'n2' }]);
    await store.clearPieces();
    expect(await store.getPieces()).toEqual([]);
  });
});
