import { describe, expect, it } from 'vitest';
import {
  clipboardClearLabel,
  idleLockLine,
  lockAfterLabel,
  offlineLimitLabel,
  secretsOpenLabel,
  secretsWindowLine,
} from './durationText';

describe('duration text', () => {
  it('labels the selects as drawn', () => {
    expect([5, 15, 60, 0].map((m) => lockAfterLabel(m as 5))).toEqual([
      '5 minutes',
      '15 minutes',
      '1 hour',
      'Never',
    ]);
    expect([1, 5, 15].map((m) => secretsOpenLabel(m as 1))).toEqual([
      '1 minute',
      '5 minutes',
      '15 minutes',
    ]);
    expect([15, 30, 60].map((s) => clipboardClearLabel(s as 15))).toEqual([
      '15 seconds',
      '30 seconds',
      '1 minute',
    ]);
    expect([3, 7, 14, 0].map((d) => offlineLimitLabel(d as 3))).toEqual([
      '3 days',
      'Week',
      '2 weeks',
      'Never',
    ]);
  });

  it('follows the setting in the lock screen and vault lines', () => {
    expect(idleLockLine(15)).toBe('Locked after 15 minutes away.');
    expect(idleLockLine(5)).toBe('Locked after 5 minutes away.');
    expect(idleLockLine(60)).toBe('Locked after 1 hour away.');
    expect(secretsWindowLine(1)).toBe('They lock again after 1 minute.');
    expect(secretsWindowLine(15)).toBe('They lock again after 15 minutes.');
  });
});
