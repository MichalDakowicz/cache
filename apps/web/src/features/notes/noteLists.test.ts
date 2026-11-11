import { findNoteByTitle } from '@cache/core';
import type { Note } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { mergeLists, restoreTarget } from './noteLists';
import { pickerChoices } from './pickerChoices';

const note = (id: string, title: string, extra: Partial<Note> = {}) =>
  ({
    id,
    title,
    body: title,
    updatedAt: `2026-01-0${id}`,
    archivedAt: null,
    trashedAt: null,
    ...extra,
  }) as Note;

describe('mergeLists', () => {
  it('puts the main notes first, then the section', () => {
    const a = note('1', 'a');
    const b = note('2', 'b', { trashedAt: 'x' });
    expect(mergeLists([a], [b])).toEqual([a, b]);
    expect(mergeLists([a], [])).toEqual([a]);
  });
});

describe('restoreTarget', () => {
  it('puts a live note back in the notes', () => {
    expect(restoreTarget({ archivedAt: null, trashedAt: null }, null, 'archive')).toBe('main');
    expect(restoreTarget({ archivedAt: null, trashedAt: null }, 'trash', 'trash')).toBe('main');
  });
  it('keys on the list actually shown', () => {
    const archived = { archivedAt: 'x', trashedAt: null };
    const trashed = { archivedAt: null, trashedAt: 'x' };
    expect(restoreTarget(archived, 'archive', 'archive')).toBe('side');
    expect(restoreTarget(trashed, 'trash', 'trash')).toBe('side');
    expect(restoreTarget(trashed, 'archive', 'archive')).toBeNull();
    expect(restoreTarget(archived, 'trash', 'trash')).toBeNull();
  });
  it('ignores a section that is closed (its list is empty)', () => {
    expect(restoreTarget({ archivedAt: 'x', trashedAt: null }, null, 'archive')).toBeNull();
  });
});

describe('wikilink targets leave out the archive and trash', () => {
  const live = note('1', 'NAS');
  const old = note('2', 'NAS', { archivedAt: 'x', updatedAt: '2026-02-01' });
  const gone = note('3', 'Router', { trashedAt: 'x' });

  it('resolves a title from the main notes only', () => {
    expect(findNoteByTitle([live], 'nas')?.id).toBe('1');
    expect(findNoteByTitle([live], 'router')).toBeUndefined();
    // the merged list is not for titles: the newer archived note would win
    expect(findNoteByTitle(mergeLists([live], [old]), 'nas')?.id).toBe('2');
  });

  it('the picker never offers archived or trashed notes, nor the open one', () => {
    const ids = pickerChoices([live, old, gone, note('4', 'Other')], '4').map((n) => n.id);
    expect(ids).toEqual(['1']);
  });

  it('the picker skips untitled notes and caps the list', () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      note(String(i + 1), `t${i}`, { updatedAt: `2026-01-${10 + i}` }),
    );
    expect(pickerChoices([...many, note('9', '')], 'x')).toHaveLength(8);
    expect(pickerChoices([note('9', '')], 'x')).toEqual([]);
  });
});
