import { describe, expect, it } from 'vitest';
import { growsIn, markGrow, takeGrow } from './growIn';

describe('grow in', () => {
  it('a new picture grows once, at its own shape', () => {
    markGrow('a', { width: 200, height: 100 });
    expect(takeGrow('a')).toEqual({ ratio: 2 });
    expect(takeGrow('a')).toBeNull();
  });

  it('an old picture and an unmarked one do not grow; an unknown size leaves the shape open', () => {
    expect(takeGrow('old')).toBeNull();
    markGrow('b');
    expect(takeGrow('b')).toEqual({ ratio: undefined });
  });

  it('reduced motion shows the row at once', () => {
    expect(growsIn(true, true)).toBe(false);
    expect(growsIn(true, false)).toBe(true);
    expect(growsIn(false, false)).toBe(false);
  });
});
