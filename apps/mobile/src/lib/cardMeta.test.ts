import { describe, expect, it } from 'vitest';
import type { Note } from '@cache/core';
import { cardMeta } from './cardMeta';

const NOW = Date.parse('2026-11-15T12:00:00Z');

const note = (patch: Partial<Note>): Note => ({
  id: '1',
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
  updatedAt: '2026-11-13T12:00:00Z',
  createdAt: '2026-11-01T12:00:00Z',
  ...patch,
});

describe('cardMeta', () => {
  it('shows the age alone for a plain note', () => {
    expect(cardMeta(note({}), NOW)).toEqual(['2d']);
  });

  it('counts checklist items, then tags, then the age', () => {
    const checklist = [
      { index: 0, text: 'a', checked: true },
      { index: 1, text: 'b', checked: false },
    ];
    expect(cardMeta(note({ checklist, tags: ['matro'] }), NOW)).toEqual([
      '1 of 2',
      '· #matro',
      '· 2d',
    ]);
  });
});
