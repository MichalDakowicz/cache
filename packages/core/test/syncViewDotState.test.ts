import type { SyncStatus } from '../src';
import { describe, expect, it } from 'vitest';
import { dotTarget, syncDot } from '../src/syncView/dotState';

const status = (over: Partial<SyncStatus> = {}): SyncStatus => ({
  offline: false,
  pending: 0,
  failing: false,
  refused: 0,
  conflicts: 0,
  lastSyncedAt: null,
  pulledOnce: false,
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

describe('dotTarget', () => {
  const note = { table: 'notes', id: 'n1' } as const;
  const doc = { table: 'docs', id: 'd1' } as const;
  it('opens the first refused item when the dot is about a refused edit', () => {
    expect(dotTarget(status({ refused: 2, failing: true }), [doc, note], [])).toEqual(doc);
  });
  it('opens the first item in conflict, which a refused one never outranks', () => {
    expect(dotTarget(status({ conflicts: 2 }), [], [note, doc])).toEqual(note);
    expect(dotTarget(status({ refused: 1, conflicts: 1 }), [doc], [note])).toEqual(note);
  });
  it('opens Settings for every other state, and when the row is not known yet', () => {
    expect(dotTarget(status({ offline: true }), [], [])).toBe('settings');
    expect(dotTarget(status({ failing: true }), [], [])).toBe('settings');
    expect(dotTarget(status({ refused: 1 }), [], [])).toBe('settings');
    expect(dotTarget(status({ conflicts: 1 }), [], [])).toBe('settings');
  });
});
