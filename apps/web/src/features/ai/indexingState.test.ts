import { afterEach, describe, expect, it, vi } from 'vitest';
import { isIndexing, setIndexing, subscribeIndexing } from './indexingState';

afterEach(() => setIndexing(false));

describe('indexing state', () => {
  it('tells subscribers only when the value changes', () => {
    const seen = vi.fn();
    const stop = subscribeIndexing(seen);
    setIndexing(true);
    setIndexing(true);
    expect(isIndexing()).toBe(true);
    setIndexing(false);
    expect(seen).toHaveBeenCalledTimes(2);
    stop();
    setIndexing(true);
    expect(seen).toHaveBeenCalledTimes(2);
  });
});
