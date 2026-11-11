import type { SyncStatus } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { syncDot } from './dotState';

const status = (over: Partial<SyncStatus> = {}): SyncStatus => ({
  offline: false,
  pending: 0,
  failing: false,
  refused: 0,
  conflicts: 0,
  lastSyncedAt: null,
  ...over,
});

describe('syncDot', () => {
  it('shows nothing when everything is synced, or edits are merely in flight', () => {
    expect(syncDot(status(), 0)).toBeNull();
    expect(syncDot(status({ pending: 2 }), 2)).toBeNull();
  });
  it('is faint and counts waiting edits when offline', () => {
    expect(syncDot(status({ offline: true }), 0)).toEqual({ tone: 'faint', label: 'Offline' });
    expect(syncDot(status({ offline: true }), 1)?.label).toBe('Offline · 1 edit waiting');
    expect(syncDot(status({ offline: true }), 3)?.label).toBe('Offline · 3 edits waiting');
  });
  it('is warn when retrying, refused or in conflict', () => {
    expect(syncDot(status({ failing: true }), 1)).toEqual({
      tone: 'warn',
      label: "Couldn't sync · retrying",
    });
    expect(syncDot(status({ failing: true, refused: 1 }), 1)).toEqual({
      tone: 'warn',
      label: "Couldn't save. Copy your text.",
    });
    expect(syncDot(status({ conflicts: 1 }), 1)).toEqual({
      tone: 'warn',
      label: 'Edited in two places',
    });
  });
  it('prefers conflict, then refused, then offline, then retrying', () => {
    const all = { conflicts: 1, refused: 1, failing: true, offline: true };
    expect(syncDot(status(all), 2)?.label).toBe('Edited in two places');
    expect(syncDot(status({ ...all, conflicts: 0 }), 2)?.label).toBe(
      "Couldn't save. Copy your text.",
    );
    expect(syncDot(status({ ...all, conflicts: 0, refused: 0 }), 2)?.label).toBe(
      'Offline · 2 edits waiting',
    );
  });
  it('says retrying only while online', () => {
    expect(syncDot(status({ failing: true, offline: true }), 0)?.label).toBe('Offline');
    expect(syncDot(status({ failing: true }), 1)?.label).toBe("Couldn't sync · retrying");
  });
});
