import { describe, expect, it } from 'vitest';
import type { ImportNote, KeepRow } from '@cache/core';
import { keepDoneText, keepSheet } from './keepText';

const row = (line: string, duplicate: boolean): KeepRow => ({
  note: { line, images: [] } as unknown as ImportNote,
  duplicate,
});

describe('keep sheet text', () => {
  it('counts only new notes in the title and dims duplicates', () => {
    const m = keepSheet({
      rows: [row('Groceries · Oat milk', false), row('Gift ideas · Mum', true)],
      trashed: 0,
      withImages: 0,
    });
    expect(m.title).toBe('Import 1 note');
    expect(m.rows).toEqual([
      { line: 'Groceries · Oat milk', duplicate: false },
      { line: 'Gift ideas · Mum · already here', duplicate: true },
    ]);
    expect(m.notes).toEqual([]);
    expect(m.canImport).toBe(true);
  });

  it('shows the image and trash lines only when there is something to say', () => {
    const m = keepSheet({ rows: [row('a', false), row('b', false)], trashed: 2, withImages: 4 });
    expect(m.title).toBe('Import 2 notes');
    expect(m.notes).toEqual(['4 had images, not imported', "2 were in Keep's trash, not imported"]);
  });

  it('says was for a single trashed note', () => {
    const m = keepSheet({ rows: [row('a', false)], trashed: 1, withImages: 1 });
    expect(m.notes).toEqual(['1 had images, not imported', "1 was in Keep's trash, not imported"]);
  });

  it('cannot import when nothing is new', () => {
    const m = keepSheet({ rows: [row('a', true)], trashed: 0, withImages: 0 });
    expect(m.title).toBe('Import 0 notes');
    expect(m.canImport).toBe(false);
  });

  it('words the toast', () => {
    expect(keepDoneText(212, 3)).toBe('Imported 212 notes · 3 already here');
    expect(keepDoneText(1, 0)).toBe('Imported 1 note');
  });
});
