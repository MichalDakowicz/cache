import { describe, expect, it } from 'vitest';
import type { Note } from '@cache/core';
import { badgeLabel } from '@cache/core';
import { cardMeta, docMeta } from './cardMeta';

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

describe('docMeta', () => {
  it('reads tags, then when it was edited', () => {
    const doc = { tags: ['homelab'], updatedAt: '2026-11-12T12:00:00Z' };
    expect(docMeta(doc, NOW)).toEqual(['#homelab', '· edited 3d ago']);
  });

  it('starts at the age without tags', () => {
    expect(docMeta({ tags: [], updatedAt: '2026-11-15T11:59:30Z' }, NOW)).toEqual([
      'edited just now',
    ]);
  });
});

describe('the doc badge', () => {
  it('counts words like the web, with a thousands separator and no singular', () => {
    expect(badgeLabel(`# T\n${'word '.repeat(1283)}`)).toBe('Doc · 1,284 words');
    expect(badgeLabel('# one')).toMatch(/^Doc · 1 words$/);
  });
});
