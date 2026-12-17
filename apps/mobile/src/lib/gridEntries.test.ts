import { describe, expect, it } from 'vitest';
import type { Doc, Note } from '@cache/core';
import { gridItems, hasEverythingElse, isNote, itemKey } from './gridEntries';

const note = (id: string, updatedAt: string, pinned = false) =>
  ({ id, updatedAt, pinned, checklist: [] }) as unknown as Note;
const doc = (id: string, updatedAt: string) => ({ id, updatedAt, tags: [] }) as unknown as Doc;

describe('gridItems', () => {
  it('puts docs among unpinned notes by when they were edited', () => {
    const out = gridItems(
      [note('p', '2026-01-01', true), note('a', '2026-03-01'), note('b', '2026-01-02')],
      [doc('d1', '2026-02-01'), doc('d2', '2025-12-01')],
    );
    expect(out.map((i) => i.id)).toEqual(['p', 'a', 'd1', 'b', 'd2']);
  });

  it('never puts a doc before a pinned note', () => {
    const out = gridItems([note('p', '2026-01-01', true)], [doc('d', '2026-05-01')]);
    expect(out.map((i) => i.id)).toEqual(['p', 'd']);
  });

  it('is just the notes without docs', () => {
    const notes = [note('a', '2026-01-01')];
    expect(gridItems(notes, [])).toBe(notes);
  });

  it('keys a note and a doc with the same id apart', () => {
    const out = gridItems([note('x', '2026-01-02')], [doc('x', '2026-01-01')]);
    expect(out.map(itemKey)).toEqual(['note:x', 'doc:x']);
  });

  it('tells a note from a doc', () => {
    expect(isNote(note('a', 'x'))).toBe(true);
    expect(isNote(doc('d', 'x'))).toBe(false);
  });
});

describe('hasEverythingElse', () => {
  it('counts docs: a pinned note over only docs still labels what is below', () => {
    expect(hasEverythingElse([], [doc('d', 'x')])).toBe(true);
    expect(hasEverythingElse([note('a', 'x')], [])).toBe(true);
    expect(hasEverythingElse([], [])).toBe(false);
  });
});
