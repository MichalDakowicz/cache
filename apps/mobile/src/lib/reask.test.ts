import { describe, expect, it } from 'vitest';
import { reaskLine } from './reask';

describe('reaskLine', () => {
  it('says what board 08 says', () => {
    expect(reaskLine(3, true)).toBe(
      "It's been 3 days. Type your password once — fingerprint works again after.",
    );
  });

  it('names the usual spans and leaves the fingerprint out when there is none', () => {
    expect(reaskLine(7, false)).toBe("It's been a week. Type your password once.");
    expect(reaskLine(14, false)).toBe("It's been 2 weeks. Type your password once.");
    expect(reaskLine(1, false)).toBe("It's been a day. Type your password once.");
  });
});
