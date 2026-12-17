import { describe, expect, it } from 'vitest';
import { resultHint, resultLabel } from './display';
import type { SearchResult } from './types';

describe('resultLabel', () => {
  it('falls back to the first words without the hit marks', () => {
    expect(resultLabel({ kind: 'note', title: 'NAS', snippet: '' })).toBe('NAS');
    expect(resultLabel({ kind: 'note', title: '', snippet: '\ue000buy\ue001 milk today' })).toBe(
      'buy milk today',
    );
  });
});

describe('a doc result', () => {
  const NOW = Date.parse('2026-11-15T12:00:00Z');
  const doc = {
    kind: 'doc',
    title: '',
    snippet: 'a b c d e f g h i j',
    tags: ['ops'],
  } as SearchResult;

  it('keeps its whole text as the label when it has no title, where a note keeps only the first words', () => {
    expect(resultLabel(doc)).toBe('a b c d e f g h i j');
    expect(resultLabel({ ...doc, kind: 'note' })).not.toBe('a b c d e f g h i j');
    expect(resultLabel({ ...doc, title: 'Runbook' })).toBe('Runbook');
  });

  it('is hinted "doc", where a note is hinted with its tags', () => {
    expect(resultHint(doc, NOW)).toBe('doc');
    const note = { ...doc, kind: 'note', pinned: false, updatedAt: '2026-11-15T11:00:00Z' };
    expect(resultHint(note as SearchResult, NOW)).toBe('#ops');
  });
});
