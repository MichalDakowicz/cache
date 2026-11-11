import { describe, expect, it } from 'vitest';
import type { SyncConflict } from '@cache/core';
import { conflictKey, pickConflict, reopenFor, type Held } from './queuePolicy';

const c = (table: 'notes' | 'docs', id: string): SyncConflict => ({
  table,
  id,
  mine: '',
  theirs: '',
  base: null,
  theirsUpdatedAt: 'u',
  editedBy: null,
  mineOffline: false,
  at: 't',
});
const none: Held = { dismissed: new Set(), merging: new Set() };
const [a, b, d] = [c('notes', 'a'), c('docs', 'b'), c('notes', 'c')] as [
  SyncConflict,
  SyncConflict,
  SyncConflict,
];
const list = [a, b, d];

describe('which conflict shows', () => {
  it('shows the first when nothing is open', () => {
    expect(pickConflict(list, none, null, null)).toBe(a);
  });

  it('prefers the open note or doc', () => {
    expect(pickConflict(list, none, { table: 'docs', id: 'b' }, null)).toBe(b);
  });

  it('keeps the one already showing', () => {
    expect(pickConflict(list, none, { table: 'docs', id: 'b' }, 'notes:c')).toBe(d);
  });

  it('skips dismissed ones and ones inside their undo window, and queues the next', () => {
    const held: Held = { dismissed: new Set(['notes:a']), merging: new Set(['docs:b']) };
    expect(pickConflict(list, held, null, null)).toBe(d);
    const all: Held = { ...held, dismissed: new Set(['notes:a', 'notes:c']) };
    expect(pickConflict(list, all, null, null)).toBeNull();
  });

  it('moves on when the one showing is resolved', () => {
    expect(pickConflict([b, d], none, null, 'notes:a')).toBe(b);
  });

  it('brings a dismissed conflict back only when its item is opened', () => {
    const dismissed = new Set([conflictKey(a)]);
    expect(reopenFor(dismissed, { table: 'docs', id: 'b' })).toBe(dismissed);
    expect(reopenFor(dismissed, null)).toBe(dismissed);
    expect(reopenFor(dismissed, { table: 'notes', id: 'a' }).size).toBe(0);
  });
});
