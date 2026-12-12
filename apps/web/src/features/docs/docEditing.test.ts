import { describe, expect, it } from 'vitest';
import { History } from './docHistory';
import { mergeDocs } from './mergeDocs';
import { matchesDocFilter } from './docFilters';
import { type Doc, type Note, NO_FILTER } from '@cache/core';

describe('History', () => {
  const snap = (t: string) => ({ lines: [t], row: 0, col: 0 });
  it('groups typing in a burst, not structure', () => {
    const h = new History();
    h.record(snap('a'), true, 1000);
    h.record(snap('ab'), true, 1200);
    h.record(snap('abc'), false, 1300);
    expect(h.undo(snap('abcd'))).toEqual(snap('abc'));
    expect(h.undo(snap('abc'))).toEqual(snap('a'));
    expect(h.undo(snap('a'))).toBeNull();
    expect(h.redo(snap('a'))).toEqual(snap('abc'));
  });
});

describe('doc cards', () => {
  const NOW = new Date('2026-11-09T12:00:00Z').getTime();
  const ago = (ms: number) => new Date(NOW - ms).toISOString();
  const doc = (over: Partial<Doc>): Doc => ({
    id: 'd',
    title: '',
    body: '',
    tags: [],
    fromNoteId: null,
    aiExcluded: false,
    trashedAt: null,
    updatedAt: ago(0),
    createdAt: ago(0),
    ...over,
  });
  it('filters docs like notes', () => {
    const d = doc({ tags: ['a'], body: 'see https://x.dev' });
    expect(matchesDocFilter(d, { kind: 'docs', tag: null }, NOW)).toBe(true);
    expect(matchesDocFilter(d, { kind: 'lists', tag: null }, NOW)).toBe(false);
    expect(matchesDocFilter(d, { kind: 'links', tag: null }, NOW)).toBe(true);
    expect(matchesDocFilter(d, { kind: 'all', tag: 'b' }, NOW)).toBe(false);
    expect(matchesDocFilter(d, NO_FILTER, NOW)).toBe(true);
  });
  it('places docs among notes by edit time, never above pinned ones', () => {
    const note = (id: string, at: number, pinned = false) =>
      ({ id, updatedAt: ago(at), pinned }) as unknown as Note;
    const out = mergeDocs(
      [note('p', 9e9, true), note('n1', 1000), note('n2', 5000)],
      [doc({ id: 'd1', updatedAt: ago(2000) }), doc({ id: 'd2', updatedAt: ago(9e9) })],
    );
    expect(out.map((x) => x.id)).toEqual(['p', 'n1', 'd1', 'n2', 'd2']);
  });
});
