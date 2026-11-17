import { describe, expect, it } from 'vitest';
import type { SyncConflict } from '../sync/index';
import { conflictFor, conflictKey } from './queuePolicy';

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
const [a, b] = [c('notes', 'a'), c('docs', 'b')] as [SyncConflict, SyncConflict];
const list = [a, b];

describe('which conflict an item shows', () => {
  it("finds the open item's own conflict", () => {
    expect(conflictFor(list, new Set(), { table: 'docs', id: 'b' })).toBe(b);
    expect(conflictKey(a)).toBe('notes:a');
  });

  it('shows nothing for an item without one, or for none open', () => {
    expect(conflictFor(list, new Set(), { table: 'notes', id: 'b' })).toBeUndefined();
    expect(conflictFor(list, new Set(), null)).toBeUndefined();
  });

  it('shows nothing while its Undo window is open, so a card has no mark either', () => {
    expect(conflictFor(list, new Set(['notes:a']), { table: 'notes', id: 'a' })).toBeUndefined();
    expect(conflictFor(list, new Set(['notes:a']), { table: 'docs', id: 'b' })).toBe(b);
  });
});
