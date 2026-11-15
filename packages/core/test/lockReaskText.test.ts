import { describe, expect, it } from 'vitest';
import { reaskText } from '../src/lock/reaskText';

describe('reaskText', () => {
  it('names the span like the prototype', () => {
    expect(reaskText(3, true)).toBe(
      "It's been 3 days. Type your password once — biometrics work again after.",
    );
  });
  it('words one day, a week and two weeks', () => {
    expect(reaskText(1, false)).toBe("It's been a day. Type your password once.");
    expect(reaskText(7, false)).toBe("It's been a week. Type your password once.");
    expect(reaskText(14, false)).toBe("It's been 2 weeks. Type your password once.");
  });
  it('handles the automatic rarely-used span', () => {
    expect(reaskText(5, false)).toBe("It's been 5 days. Type your password once.");
  });
});
