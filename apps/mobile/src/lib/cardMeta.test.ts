import { describe, expect, it } from 'vitest';
import type { Note } from '@cache/core';
import { badgeLabel } from '@cache/core';
import { cardMeta, cardPicList, docMeta } from './cardMeta';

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

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const tok = (id: string, place: string) => `![](cache-image:${id} "${place}")`;

describe('cardMeta with attachments', () => {
  it('says "1 attachment", then "N attachments", after the age', () => {
    expect(cardMeta(note({ body: tok(A, 'attachment') }), NOW)).toEqual(['2d', '· 1 attachment']);
    expect(
      cardMeta(
        note({ body: `${tok(A, 'attachment')}\n${tok(B, 'attachment')}`, tags: ['x'] }),
        NOW,
      ),
    ).toEqual(['#x', '· 2d', '· 2 attachments']);
  });
});

describe('cardPicList', () => {
  it('shows two headers and counts the rest on the second', () => {
    expect(cardPicList(['a', 'b', 'c', 'd'], 't')).toEqual([
      { id: 'a', more: 0 },
      { id: 'b', more: 2 },
    ]);
    expect(cardPicList(['a', 'b'], null)).toEqual([
      { id: 'a', more: 0 },
      { id: 'b', more: 0 },
    ]);
  });

  it('falls back to the first picture in the text, and to nothing', () => {
    expect(cardPicList([], 't')).toEqual([{ id: 't', more: 0 }]);
    expect(cardPicList([], null)).toEqual([]);
  });
});

describe('docMeta', () => {
  it('reads tags, then when it was edited', () => {
    const doc = { body: '', tags: ['homelab'], updatedAt: '2026-11-12T12:00:00Z' };
    expect(docMeta(doc, NOW)).toEqual(['#homelab', '· edited 3d ago']);
  });

  it('starts at the age without tags', () => {
    expect(docMeta({ body: '', tags: [], updatedAt: '2026-11-15T11:59:30Z' }, NOW)).toEqual([
      'edited just now',
    ]);
  });
});

describe('docMeta with attachments', () => {
  it('counts them after the age, like a note card', () => {
    const doc = { body: tok(A, 'attachment'), tags: [], updatedAt: '2026-11-12T12:00:00Z' };
    expect(docMeta(doc, NOW)).toEqual(['edited 3d ago', '· 1 attachment']);
  });
});

describe('the doc badge', () => {
  it('counts words like the web, with a thousands separator and no singular', () => {
    expect(badgeLabel(`# T\n${'word '.repeat(1283)}`)).toBe('Doc · 1,284 words');
    expect(badgeLabel('# one')).toMatch(/^Doc · 1 words$/);
  });
});
