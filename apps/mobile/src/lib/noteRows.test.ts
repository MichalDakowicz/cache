import { describe, expect, it } from 'vitest';
import type { ViewRow } from '@cache/core';
import { baseOf, noteFromRow, selectNotes, viewOfNote } from './noteRows';

const row = (id: string, extra: Record<string, unknown> = {}): ViewRow => ({
  id,
  updated_at: '2026-11-10T10:00:00.000Z',
  pending: false,
  base: { updatedAt: '2026-11-10T10:00:00.000Z', body: 'x' },
  snapshot: null,
  body: 'Title\n- [ ] a\n- [x] b',
  note_tags: [{ tags: { name: 'zeta' } }, { tags: { name: 'alpha' } }],
  ...extra,
});

describe('noteFromRow', () => {
  it('reads the checklist, sorted tags and flags', () => {
    const n = noteFromRow(row('1', { pinned: true, tint: 'sand', ai_excluded: true }));
    expect(n.checklist.map((i) => i.checked)).toEqual([false, true]);
    expect(n.tags).toEqual(['alpha', 'zeta']);
    expect(n.pinned && n.aiExcluded && n.tint === 'sand').toBe(true);
  });

  it('keeps the base the row was read from', () => {
    expect(baseOf(noteFromRow(row('1')))?.body).toBe('x');
    expect(baseOf({})).toBeNull();
  });
});

describe('selectNotes', () => {
  const rows = [
    row('old', { updated_at: '2026-11-01T00:00:00Z' }),
    row('new', { updated_at: '2026-11-09T00:00:00Z' }),
    row('pin', { updated_at: '2026-10-01T00:00:00Z', pinned: true }),
    row('arch', { archived_at: '2026-11-02T00:00:00Z' }),
    row('bin', { trashed_at: '2026-11-03T00:00:00Z', archived_at: '2026-11-02T00:00:00Z' }),
  ];

  it('puts pinned first, then newest', () => {
    expect(selectNotes(rows, 'notes').map((n) => n.id)).toEqual(['pin', 'new', 'old']);
  });

  it('splits archive and trash', () => {
    expect(selectNotes(rows, 'archive').map((n) => n.id)).toEqual(['arch']);
    expect(selectNotes(rows, 'trash').map((n) => n.id)).toEqual(['bin']);
  });

  it('names the place of a note', () => {
    expect(viewOfNote({ archivedAt: 'x', trashedAt: 'y' })).toBe('trash');
    expect(viewOfNote({ archivedAt: 'x', trashedAt: null })).toBe('archive');
    expect(viewOfNote({ archivedAt: null, trashedAt: null })).toBe('notes');
  });
});
