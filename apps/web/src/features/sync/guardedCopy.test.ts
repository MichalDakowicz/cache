import type { OwnCopy } from '@cache/core';
import { describe, expect, it, vi } from 'vitest';
import { vectorsGuard } from './guardedCopy';

const fakeStore = (): OwnCopy['store'] => ({
  getPieceItems: vi.fn(async () => []),
  getPieces: vi.fn(async () => []),
  writePieces: vi.fn(async () => undefined),
  clearPieces: vi.fn(async () => undefined),
  getMeta: vi.fn(async () => undefined) as never,
  setMeta: vi.fn(async () => undefined),
});

describe('vectorsGuard', () => {
  it('hands readers the same store every time within one wipe epoch, so their cache can hit', () => {
    const guard = vectorsGuard();
    const store = fakeStore();
    expect(guard(store, 1, () => true)).toBe(guard(store, 1, () => true));
  });

  it('makes a new one for a new epoch or a new store', () => {
    const guard = vectorsGuard();
    const store = fakeStore();
    const first = guard(store, 1, () => true);
    expect(guard(store, 2, () => true)).not.toBe(first);
    expect(guard(fakeStore(), 2, () => true)).not.toBe(first);
  });

  it('still drops writes once its epoch is over', async () => {
    const guard = vectorsGuard();
    const store = fakeStore();
    let live = true;
    const guarded = guard(store, 1, () => live);
    live = false;
    await guard(store, 1, () => true).writePieces('notes', 'a', null, []);
    await guarded.clearPieces();
    expect(store.writePieces).not.toHaveBeenCalled();
    expect(store.clearPieces).not.toHaveBeenCalled();
  });
});
