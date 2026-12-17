import { describe, expect, it } from 'vitest';
import { refind } from './docRefind';

describe('refind', () => {
  const before = ['a', 'hello world', 'c'];
  it('follows the line when others are added above it', () => {
    expect(refind(before, ['new', ...before], { row: 1, col: 5 })).toEqual({ row: 2, col: 5 });
  });
  it('goes after a line typed on since, never into its text', () => {
    expect(refind(before, ['a', 'hello world, more', 'c'], { row: 1, col: 5 })).toEqual({
      row: 1,
      col: 17,
    });
  });
  it('is null (the end) when the line is gone', () => {
    expect(refind(before, ['a', 'c'], { row: 1, col: 5 })).toBeNull();
  });
});
