import { describe, expect, it, vi } from 'vitest';

const lock = { open: false, enter: new Set<() => void>() };
vi.mock('../lock/lockStore', () => ({
  isOpen: () => lock.open,
  onEnterOpen: (fn: () => void) => {
    lock.enter.add(fn);
    return () => lock.enter.delete(fn);
  },
}));
const deleted: string[] = [];
vi.mock('../../native/cacheDir', () => ({ deleteCacheFile: (u: string) => deleted.push(u) }));

const { whenOpen } = await import('./pickGuard');
const { runForgetHooks } = await import('../sync/forgetHooks');

describe('pictures picked while Cache was locked', () => {
  it('are deleted, never added, when the owner signs out before the unlock', () => {
    const add = vi.fn();
    whenOpen(add, ['file:///cache/ImagePicker/a.jpg', 'file:///cache/ImagePicker/b.jpg']);
    runForgetHooks();
    expect(deleted).toEqual(['file:///cache/ImagePicker/a.jpg', 'file:///cache/ImagePicker/b.jpg']);
    lock.open = true;
    lock.enter.forEach((fn) => fn());
    expect(add).not.toHaveBeenCalled();
  });

  it('are added at the unlock, and a later sign-out leaves them to their own run', () => {
    lock.open = false;
    deleted.length = 0;
    const add = vi.fn();
    whenOpen(add, ['file:///cache/ImagePicker/c.jpg']);
    lock.open = true;
    lock.enter.forEach((fn) => fn());
    expect(add).toHaveBeenCalledTimes(1);
    runForgetHooks();
    expect(deleted).toEqual([]);
  });
});
