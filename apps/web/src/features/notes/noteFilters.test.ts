import { describe, expect, it } from 'vitest';
import type { Note } from '@cache/core';
import { filterNotes, NO_FILTER, splitPinned, tagsInUse } from './noteFilters';
import { squashTo } from './sheetMotion';

const NOW = new Date('2026-11-09T12:00:00Z').getTime();

function note(over: Partial<Note>): Note {
  return {
    id: 'n',
    title: '',
    body: '',
    checklist: [],
    tags: [],
    pinned: false,
    tint: null,
    aiExcluded: false,
    archivedAt: null,
    trashedAt: null,
    remindAt: null,
    updatedAt: new Date(NOW).toISOString(),
    createdAt: new Date(NOW).toISOString(),
    ...over,
  };
}

const list = note({
  id: 'a',
  checklist: [{ index: 0, text: 'x', checked: false }],
  tags: ['matro'],
});
const link = note({ id: 'b', body: 'see https://example.com', tags: ['ideas', 'matro'] });
const old = note({
  id: 'c',
  updatedAt: new Date(NOW - 30 * 86_400_000).toISOString(),
  pinned: true,
});
const all = [list, link, old];
const ids = (notes: Note[]) => notes.map((n) => n.id);

describe('filterNotes', () => {
  it('keeps everything with no filter', () => {
    expect(ids(filterNotes(all, NO_FILTER, NOW))).toEqual(['a', 'b', 'c']);
  });

  it('filters by kind', () => {
    expect(ids(filterNotes(all, { kind: 'lists', tag: null }, NOW))).toEqual(['a']);
    expect(ids(filterNotes(all, { kind: 'links', tag: null }, NOW))).toEqual(['b']);
    expect(ids(filterNotes(all, { kind: 'week', tag: null }, NOW))).toEqual(['a', 'b']);
  });

  it('filters by tag', () => {
    expect(ids(filterNotes(all, { kind: 'all', tag: 'ideas' }, NOW))).toEqual(['b']);
  });
});

describe('tagsInUse', () => {
  it('orders by use, then name', () => {
    expect(tagsInUse(all)).toEqual(['matro', 'ideas']);
  });
});

describe('splitPinned', () => {
  it('separates pinned notes and keeps order', () => {
    const { pinned, rest } = splitPinned(all);
    expect(ids(pinned)).toEqual(['c']);
    expect(ids(rest)).toEqual(['a', 'b']);
  });
  it('puts the pinned Focus for this week note first', () => {
    const focus = note({ id: 'f', pinned: true, title: ' focus for this Week ' });
    const { pinned } = splitPinned([...all, focus]);
    expect(ids(pinned)).toEqual(['f', 'c']);
    expect(ids(splitPinned([{ ...focus, pinned: false }]).rest)).toEqual(['f']);
  });
});

describe('squashTo', () => {
  it('moves and scales the sheet onto the card', () => {
    const card = { left: 100, top: 50, width: 300, height: 200 };
    const sheet = { left: 0, top: 0, width: 600, height: 400 };
    expect(squashTo(card, sheet)).toBe('translate(100px,50px) scale(0.5,0.5)');
  });
});
