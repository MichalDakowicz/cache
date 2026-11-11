import { describe, expect, it } from 'vitest';
import { oldestFirst } from './oldestFirst';

describe('oldestFirst', () => {
  it('orders by when the conflict came up, and keeps ties in order', () => {
    const list = [
      { id: 'c', at: '2026-11-11T10:00:02.000Z' },
      { id: 'a', at: '2026-11-11T10:00:01.000Z' },
      { id: 'b', at: '2026-11-11T10:00:01.000Z' },
    ];
    expect(oldestFirst(list).map((c) => c.id)).toEqual(['a', 'b', 'c']);
    expect(list[0]?.id).toBe('c');
  });
});
