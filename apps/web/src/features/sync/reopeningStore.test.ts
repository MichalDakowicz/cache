import { createMemoryStore, type LocalStore } from '@cache/core';
import { describe, expect, it, vi } from 'vitest';
import { reopeningStore } from './reopeningStore';

const closed = (): LocalStore => {
  const error = Object.assign(new Error('The database connection is closing'), {
    name: 'InvalidStateError',
  });
  const dead = createMemoryStore();
  return Object.fromEntries(
    Object.keys(dead).map((k) => [k, () => Promise.reject(error)]),
  ) as unknown as LocalStore;
};

/** Real stores have a close; the dead one still rejects every other call. */
const closable = (): LocalStore => ({ ...closed(), close: () => undefined });

describe('a store whose database was closed', () => {
  it('opens it again once and carries on', async () => {
    const live = createMemoryStore();
    await live.setMeta('k', 'v');
    const reopen = vi.fn(() => Promise.resolve(live));
    const store = reopeningStore(closed(), reopen);
    expect(await store.getMeta('k')).toBe('v');
    expect(await store.getMeta('k')).toBe('v');
    expect(reopen).toHaveBeenCalledOnce();
  });

  it('shares one reopening between calls made together', async () => {
    const reopen = vi.fn(() => Promise.resolve(createMemoryStore()));
    const store = reopeningStore(closed(), reopen);
    await Promise.all([store.getQueue(), store.getConflicts(), store.getRows('notes')]);
    expect(reopen).toHaveBeenCalledOnce();
  });

  it('gives up with the original error when it cannot open again, and tries again next time', async () => {
    const reopen = vi
      .fn()
      .mockRejectedValueOnce(new Error('blocked'))
      .mockResolvedValueOnce(createMemoryStore());
    const store = reopeningStore(closed(), reopen);
    await expect(store.getQueue()).rejects.toMatchObject({ name: 'InvalidStateError' });
    expect(await store.getQueue()).toEqual([]);
  });

  it('does not reopen for any other error', async () => {
    const broken = createMemoryStore();
    broken.getQueue = () => Promise.reject(new Error('quota'));
    const reopen = vi.fn();
    await expect(reopeningStore(broken, reopen).getQueue()).rejects.toThrow('quota');
    expect(reopen).not.toHaveBeenCalled();
  });
});

describe('a store that was closed on purpose', () => {
  it('rejects a late call instead of opening the database again', async () => {
    const reopen = vi.fn(() => Promise.resolve(createMemoryStore()));
    const store = reopeningStore(closable(), reopen);
    store.close?.();
    await expect(store.setMeta('k', 'v')).rejects.toMatchObject({ name: 'InvalidStateError' });
    expect(reopen).not.toHaveBeenCalled();
  });

  it('closes what an unfinished reopening produced and rejects', async () => {
    const late = createMemoryStore();
    const lateClose = vi.fn();
    late.close = lateClose;
    let release: () => void = () => undefined;
    const reopen = () =>
      new Promise<LocalStore>((resolve) => {
        release = () => resolve(late);
      });
    const store = reopeningStore(closable(), reopen);
    const call = store.setMeta('k', 'v');
    await vi.waitFor(() => expect(release).not.toBe(undefined));
    store.close?.();
    release();
    await expect(call).rejects.toMatchObject({ name: 'InvalidStateError' });
    expect(lateClose).toHaveBeenCalledOnce();
  });
});
