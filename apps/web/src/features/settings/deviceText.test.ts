import { describe, expect, it } from 'vitest';
import { DEFAULT_POLICY } from '@cache/core';
import { deviceSummary, lastSeenLabel } from './deviceText';

const NOW = Date.UTC(2026, 10, 9, 12);
const MIN = 60_000;
const HOUR = 60 * MIN;

describe('lastSeenLabel', () => {
  it('reads like the prototype', () => {
    expect(lastSeenLabel(NOW - 30_000, NOW)).toBe('now');
    expect(lastSeenLabel(NOW - 5 * MIN, NOW)).toBe('5 min ago');
    expect(lastSeenLabel(NOW - 2 * HOUR, NOW)).toBe('2h ago');
    expect(lastSeenLabel(NOW - 30 * HOUR, NOW)).toBe('yesterday');
    expect(lastSeenLabel(NOW - 80 * HOUR, NOW)).toBe('3 days ago');
  });
  it('handles never and clock skew', () => {
    expect(lastSeenLabel(null, NOW)).toBe('never');
    expect(lastSeenLabel(NOW + HOUR, NOW)).toBe('now');
  });
});

describe('deviceSummary', () => {
  it('joins policy and last seen', () => {
    expect(deviceSummary({ ...DEFAULT_POLICY, open: 'none' }, '2h ago')).toBe(
      'Opens without asking · password for secrets · 2h ago',
    );
  });
});
