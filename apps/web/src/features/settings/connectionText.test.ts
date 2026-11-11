import { describe, expect, it } from 'vitest';
import { connectionHint, disconnectHint, syncedAgo } from './connectionText';

const NOW = Date.parse('2026-11-11T12:00:00Z');
const MIN = 60_000;
const HOUR = 60 * MIN;
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const SINCE = Date.parse('2026-11-09T12:00:00Z');

describe('syncedAgo', () => {
  it('reads like the prototype', () => {
    expect(syncedAgo(ago(20_000), NOW)).toBe('just now');
    expect(syncedAgo(ago(90_000), NOW)).toBe('1 min ago');
    expect(syncedAgo(ago(5 * MIN), NOW)).toBe('5 min ago');
    expect(syncedAgo(ago(2 * HOUR), NOW)).toBe('2h ago');
    expect(syncedAgo(ago(30 * HOUR), NOW)).toBe('yesterday');
    expect(syncedAgo(ago(80 * HOUR), NOW)).toBe('Nov 8');
  });
});

describe('connectionHint', () => {
  const base = { since: SINCE, offline: false, now: NOW };
  it('online: since and synced', () => {
    expect(connectionHint({ ...base, lastSyncedAt: ago(10_000) })).toBe(
      'Connected since Nov 9 · synced just now',
    );
  });
  it('offline: since and last synced', () => {
    expect(connectionHint({ ...base, offline: true, lastSyncedAt: ago(5 * MIN) })).toBe(
      'Connected since Nov 9 · last synced 5 min ago',
    );
  });
  it('leaves out what is unknown', () => {
    expect(connectionHint({ ...base, lastSyncedAt: null })).toBe('Connected since Nov 9');
    expect(connectionHint({ ...base, since: null, lastSyncedAt: ago(5 * MIN) })).toBe(
      'Synced 5 min ago',
    );
    expect(connectionHint({ ...base, since: null, lastSyncedAt: null })).toBeUndefined();
  });
});

describe('disconnectHint', () => {
  it('counts waiting edits, otherwise says what disconnecting does', () => {
    expect(disconnectHint(1)).toBe('1 edit waiting to sync');
    expect(disconnectHint(3)).toBe('3 edits waiting to sync');
    expect(disconnectHint(0)).toBe('Removes the local copy. Your notes stay on the server.');
  });
});
