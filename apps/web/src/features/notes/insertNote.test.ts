import type { Note } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { insertNote } from './insertNote';

const note = (id: string, updatedAt: string) => ({ id, updatedAt }) as Note;

describe('insertNote', () => {
  const list = [note('a', '2026-03'), note('b', '2026-02'), note('c', '2026-01')];

  it('puts a note back where its edit time belongs', () => {
    expect(insertNote(list, note('x', '2026-02-15')).map((n) => n.id)).toEqual([
      'a',
      'x',
      'b',
      'c',
    ]);
    expect(insertNote(list, note('y', '2025')).map((n) => n.id)).toEqual(['a', 'b', 'c', 'y']);
  });

  it('does not add a note twice', () => {
    expect(insertNote(list, note('b', '2026-02'))).toBe(list);
  });
});
