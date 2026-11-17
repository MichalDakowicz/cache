import { describe, expect, it } from 'vitest';
import { shortAge } from '../src/search/display';

const now = Date.parse('2026-11-12T12:00:00Z');
const ago = (ms: number) => new Date(now - ms).toISOString();
const DAY = 86_400_000;

describe('shortAge', () => {
  it('uses hours, days, weeks and months', () => {
    expect(shortAge(ago(2 * 3_600_000), now)).toBe('2h');
    expect(shortAge(ago(3 * DAY), now)).toBe('3d');
    expect(shortAge(ago(7 * DAY), now)).toBe('1w');
    expect(shortAge(ago(21 * DAY), now)).toBe('3w');
    expect(shortAge(ago(35 * DAY), now)).toBe('1mo');
  });
});
