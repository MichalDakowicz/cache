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
