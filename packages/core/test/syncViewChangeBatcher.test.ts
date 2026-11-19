import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChangeBatcher } from '../src/syncView/changeBatcher';

describe('createChangeBatcher', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('applies the last change of a row once, and each row on its own', () => {
    const apply = vi.fn();
    const batcher = createChangeBatcher(apply, 100);
    batcher.push('notes', { type: 'insert', id: 'a' });
    batcher.push('notes', { type: 'update', id: 'a' });
    batcher.push('docs', { type: 'update', id: 'a' });
    expect(apply).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(apply.mock.calls).toEqual([
      ['notes', { type: 'update', id: 'a' }],
      ['docs', { type: 'update', id: 'a' }],
    ]);
  });

  it('does not apply what was cancelled', () => {
    const apply = vi.fn();
    const batcher = createChangeBatcher(apply, 100);
    batcher.push('notes', { type: 'delete', id: 'a' });
    batcher.cancel();
    vi.advanceTimersByTime(500);
    expect(apply).not.toHaveBeenCalled();
  });
});

describe('createChangeBatcher with a flood', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const fill = (n: number, batcher: ReturnType<typeof createChangeBatcher>, from = 0) => {
    for (let i = from; i < from + n; i++) batcher.push('notes', { type: 'insert', id: `r${i}` });
    vi.advanceTimersByTime(100);
  };

  it('pulls once after consecutive big flushes, and applies no rows', () => {
    const apply = vi.fn();
    const many = vi.fn();
    const batcher = createChangeBatcher(apply, 100, many);
    for (let k = 0; k < 3; k++) fill(100, batcher, k * 100);
    expect(many).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(many).toHaveBeenCalledTimes(1);
    expect(apply).not.toHaveBeenCalled();
  });

  it('applies row by row at exactly 50', () => {
    const apply = vi.fn();
    const many = vi.fn();
    fill(50, createChangeBatcher(apply, 100, many));
    vi.advanceTimersByTime(2000);
    expect(apply).toHaveBeenCalledTimes(50);
    expect(many).not.toHaveBeenCalled();
  });

  it('pulls within the cap while big flushes keep coming, and again after they stop', () => {
    const many = vi.fn();
    const batcher = createChangeBatcher(vi.fn(), 100, many);
    let k = 0;
    for (let t = 0; t < 15_000; t += 500, k++) {
      fill(100, batcher, k * 100);
      vi.advanceTimersByTime(400);
    }
    expect(many.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(many.mock.calls.length).toBeLessThanOrEqual(2);
    const during = many.mock.calls.length;
    vi.advanceTimersByTime(2000);
    expect(many.mock.calls.length).toBe(during + 1);
  });
});
