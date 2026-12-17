import { describe, expect, it } from 'vitest';
import { matchesDocFilter, NO_FILTER, tagsInUse, type Doc, type NoteFilter } from '@cache/core';
import { keepTag } from './tagFilter';

const on: NoteFilter = { kind: 'all', tag: 'homelab' };

describe('keepTag', () => {
  it('keeps the filter while its chip is in the row', () => {
    expect(keepTag(on, ['homelab', 'ideas'])).toBe(on);
  });
  it('clears it when the chip left', () => {
    expect(keepTag(on, ['ideas'])).toBe(NO_FILTER);
    expect(keepTag(on, [])).toBe(NO_FILTER);
  });
  it('leaves a filter with no tag alone', () => {
    expect(keepTag(NO_FILTER, [])).toBe(NO_FILTER);
  });
});

describe('tags over notes and docs', () => {
  const doc = (tags: string[]) => ({ tags, body: '', updatedAt: '2026-11-15T00:00:00Z' }) as Doc;

  it('the chips count the tags of docs, so a tag only a doc has is still a chip', () => {
    const chips = tagsInUse([{ tags: ['ideas'] }, doc(['ops']), doc(['ops', 'ideas'])]);
    expect(chips).toEqual(['ideas', 'ops']);
    expect(keepTag({ kind: 'all', tag: 'ops' }, chips)).toEqual({ kind: 'all', tag: 'ops' });
  });

  it('a chip filters a doc by its tags', () => {
    expect(matchesDocFilter(doc(['ops']), { kind: 'all', tag: 'ops' })).toBe(true);
    expect(matchesDocFilter(doc(['ideas']), { kind: 'all', tag: 'ops' })).toBe(false);
    expect(matchesDocFilter(doc([]), NO_FILTER)).toBe(true);
  });
});
