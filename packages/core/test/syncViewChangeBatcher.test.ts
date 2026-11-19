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
  const fill = (n: number, batcher: ReturnType<typeof createChangeBatcher>) => {
    for (let i = 0; i < n; i++) batcher.push('notes', { type: 'insert', id: `r${i}` });
    vi.advanceTimersByTime(100);
  };

  it('pulls once instead of applying rows when more than 200 arrive', () => {
    const apply = vi.fn();
    const many = vi.fn();
    fill(201, createChangeBatcher(apply, 100, many));
    expect(many).toHaveBeenCalledTimes(1);
    expect(apply).not.toHaveBeenCalled();
  });

  it('applies row by row at exactly 200', () => {
    const apply = vi.fn();
    const many = vi.fn();
    fill(200, createChangeBatcher(apply, 100, many));
    expect(apply).toHaveBeenCalledTimes(200);
    expect(many).not.toHaveBeenCalled();
  });
});
