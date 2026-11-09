import { describe, expect, it } from 'vitest';
import { dayKey } from '@cache/core';
import { intervalHint } from './intervalText';

const NOW = new Date(2026, 10, 9, 12).getTime();
const daysBack = (n: number) =>
  Array.from({ length: n }, (_, i) => dayKey(new Date(2026, 10, 9 - i)));

describe('intervalHint', () => {
  it('says 14 days for a device opened most days', () => {
    expect(intervalHint('automatic', daysBack(9), NOW)).toContain(
      'Every 2 weeks on this computer: you open Cache most days here.',
    );
  });
  it('says 5 days for a rarely used or new device', () => {
    expect(intervalHint('automatic', daysBack(2), NOW)).toContain('Every 5 days on this computer');
    expect(intervalHint('automatic', [], NOW)).toContain('Every 5 days on this computer');
  });
  it('keeps the prototype sentence alone for a manual choice', () => {
    expect(intervalHint(7, daysBack(9), NOW)).not.toContain('on this computer');
  });
});
