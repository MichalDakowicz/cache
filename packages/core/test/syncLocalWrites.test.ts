import { describe, expect, it, vi } from 'vitest';
import { createLocalWrites } from '../src/sync/localWrites';
import { isLocalError } from '../src/sync/localError';
import { ApiError } from '../src/request';
import type { SyncEngine } from '../src/sync/engineTypes';

type Fn = ReturnType<typeof vi.fn>;
type Spied = SyncEngine & { create: Fn; update: Fn; remove: Fn; row: Fn };

function engineOf(over: Record<string, unknown> = {}): Spied {
  return {
    create: vi.fn(async () => ({ id: 'n1' })),
    update: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    row: vi.fn(async () => ({ id: 'n1' })),
    ...over,
  } as unknown as Spied;
}

describe('createLocalWrites', () => {
  it('creates with the given id, or leaves the choice to the engine', async () => {
    const engine = engineOf();
    const writes = createLocalWrites(async () => engine);
    await writes.createRow('notes', { body: 'a' }, 'id-1');
    await writes.createRow('notes', { body: 'b' });
    expect(engine.create).toHaveBeenNthCalledWith(1, 'notes', { body: 'a' }, 'id-1');
    expect(engine.create).toHaveBeenNthCalledWith(2, 'notes', { body: 'b' }, undefined);
  });

  it('passes the base to an update only when there is one', async () => {
    const engine = engineOf();
    const writes = createLocalWrites(async () => engine);
    const base = { updatedAt: 't', body: 'b' };
    await writes.updateRow('notes', 'n1', { body: 'x' }, base);
    await writes.updateRow('notes', 'n1', { body: 'y' }, null);
    await writes.updateRow('notes', 'n1', { body: 'z' });
    expect(engine.update).toHaveBeenNthCalledWith(1, 'notes', 'n1', { body: 'x' }, { base });
    expect(engine.update).toHaveBeenNthCalledWith(2, 'notes', 'n1', { body: 'y' }, undefined);
    expect(engine.update).toHaveBeenNthCalledWith(3, 'notes', 'n1', { body: 'z' }, undefined);
  });

  it('removes and reads through the engine', async () => {
    const engine = engineOf();
    const writes = createLocalWrites(async () => engine);
    await writes.removeRow('docs', 'd1');
    expect(engine.remove).toHaveBeenCalledWith('docs', 'd1');
    expect(await writes.readRow('notes', 'n1')).toEqual({ id: 'n1' });
  });

  it('turns a storage failure, or an engine that cannot open, into a LocalError', async () => {
    const broken = engineOf({ row: vi.fn(async () => Promise.reject(new TypeError('disk'))) });
    const writes = createLocalWrites(async () => broken);
    expect(isLocalError(await writes.readRow('notes', 'n1').catch((e: unknown) => e))).toBe(true);
    const closed = createLocalWrites(() => Promise.reject(new Error('Forgotten')));
    expect(isLocalError(await closed.createRow('notes', {}).catch((e: unknown) => e))).toBe(true);
  });

  it('lets an ApiError keep its kind', async () => {
    const refusal = new ApiError('no', 403, '42501');
    const engine = engineOf({ update: vi.fn(async () => Promise.reject(refusal)) });
    const writes = createLocalWrites(async () => engine);
    expect(await writes.updateRow('notes', 'n1', {}).catch((e: unknown) => e)).toBe(refusal);
  });
});
