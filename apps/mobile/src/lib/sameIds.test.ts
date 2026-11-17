import { describe, expect, it } from 'vitest';
import { sameIds } from './sameIds';

describe('sameIds', () => {
  it('is true for the same ids in any order', () => {
    expect(sameIds(new Set(['a', 'b']), new Set(['b', 'a']))).toBe(true);
    expect(sameIds(new Set(), new Set())).toBe(true);
  });

  it('is false when an id differs or one set is larger', () => {
    expect(sameIds(new Set(['a']), new Set(['b']))).toBe(false);
    expect(sameIds(new Set(['a']), new Set(['a', 'b']))).toBe(false);
  });
});
