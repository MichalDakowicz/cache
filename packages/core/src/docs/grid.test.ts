import { describe, expect, it } from 'vitest';
import { NO_FILTER } from '../noteView/noteFilters';
import type { Note } from '../notes/types';
import { matchesDocFilter, mergeDocs } from './grid';
import type { Doc } from './types';

describe('doc grid helpers', () => {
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
    expect(matchesDocFilter(doc({ updatedAt: ago(8 * 86_400_000) }), { kind: 'week', tag: null }, NOW)).toBe(
      false,
    );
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
