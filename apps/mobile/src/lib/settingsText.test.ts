import { describe, expect, it } from 'vitest';
import { DEFAULT_POLICY } from '@cache/core';
import { connectionHint, syncedAgo } from './connectionText';
import { deviceSummary, lastSeenLabel } from './deviceText';
import { idleLockLine, lockAfterLabel, offlineLimitLabel } from './durationText';
import { intervalHint } from './intervalText';
import { canChange, changeFailure, confirmFailureText } from './passwordChange';

const NOW = Date.parse('2026-11-15T12:00:00Z');

describe('settings copy', () => {
  it('names durations like the web', () => {
    expect(lockAfterLabel(0)).toBe('Never');
    expect(lockAfterLabel(60)).toBe('1 hour');
    expect(offlineLimitLabel(7)).toBe('Week');
    expect(idleLockLine(15)).toBe('Locked after 15 minutes away.');
  });

  it('summarises a device the way the boards do', () => {
    expect(
      deviceSummary({ ...DEFAULT_POLICY, open: 'biometric', secrets: 'biometric' }, 'now'),
    ).toBe('Fingerprint to open · fingerprint for secrets · now');
    expect(deviceSummary({ ...DEFAULT_POLICY, open: 'none' }, '2h ago')).toBe(
      'Opens without asking · password for secrets · 2h ago',
    );
  });

  it('says when a device was last seen', () => {
    expect(lastSeenLabel(NOW - 30_000, NOW)).toBe('now');
    expect(lastSeenLabel(NOW - 2 * 3_600_000, NOW)).toBe('2h ago');
    expect(lastSeenLabel(NOW - 30 * 3_600_000, NOW)).toBe('yesterday');
    expect(lastSeenLabel(null, NOW)).toBe('never');
  });

  it('writes the connection line', () => {
    expect(
      connectionHint({ since: NOW - 1000, offline: false, lastSyncedAt: NOW, now: NOW }),
    ).toMatch(/^Connected since .+ · synced just now$/);
    expect(
      connectionHint({ since: null, offline: true, lastSyncedAt: NOW - 5 * 60_000, now: NOW }),
    ).toBe('Last synced 5 min ago');
    expect(
      connectionHint({ since: null, offline: false, lastSyncedAt: null, now: NOW }),
    ).toBeUndefined();
    expect(syncedAgo(NOW - 90_000, NOW)).toBe('1 min ago');
  });

  it('explains the automatic interval for this phone', () => {
    expect(intervalHint('automatic', [], NOW)).toContain('Every 5 days on this phone');
    expect(intervalHint(3, [], NOW)).not.toContain('on this phone');
  });

  it('gates and words the password sheets', () => {
    expect(canChange('a', 'b', 'b')).toBe(true);
    expect(canChange('a', 'b', 'c')).toBe(false);
    expect(canChange('', 'b', 'b')).toBe(false);
    expect(changeFailure(new Error('x'), true)).toBe('server');
    expect(confirmFailureText('rate-limited')).toBe('Too many tries. Wait a minute.');
  });
});
