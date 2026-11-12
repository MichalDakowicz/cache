import type { Source } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { findHeader, searchedText, stepsOf } from './askSteps';

const src = (n: number, id: string): Source => ({
  n,
  kind: 'doc',
  id,
  title: 't',
  heading: '',
  snippet: '',
  line: null,
});

describe('stepsOf', () => {
  it('counts distinct items that matched, not pieces', () => {
    const steps = stepsOf({
      searched: 412,
      sources: [src(1, 'a'), src(2, 'a'), src(3, 'b')],
      writing: 'gemma4:e4b',
      running: true,
    });
    expect(steps.map((s) => s.text)).toEqual([
      'Searched 412 notes and docs',
      'Read 2 that matched',
      'Writing · gemma4:e4b',
    ]);
    expect(steps[2]?.kind).toBe('now');
  });

  it('says "Read 1 that matched" for one', () => {
    const steps = stepsOf({ searched: 3, sources: [src(1, 'a')], writing: null, running: false });
    expect(steps[1]?.text).toBe('Read 1 that matched');
  });

  it('shows the miss step for no sources and drops Writing once done', () => {
    const steps = stepsOf({ searched: 3, sources: [], writing: 'm', running: false });
    expect(steps).toEqual([
      { key: 'searched', kind: 'done', text: 'Searched 3 notes and docs' },
      { key: 'read', kind: 'miss', text: 'Nothing in your notes matched' },
    ]);
  });
});

describe('searchedText', () => {
  it('says note for exactly one', () => {
    expect(searchedText(1)).toBe('Searched 1 note');
    expect(searchedText(2)).toBe('Searched 2 notes and docs');
  });
});

describe('findHeader', () => {
  it('is singular for one and drops the meaning half when it did not answer', () => {
    expect(findHeader(2, true)).toBe('2 likely matches · by meaning, not just words');
    expect(findHeader(1, true)).toBe('1 likely match · by meaning, not just words');
    expect(findHeader(2, false)).toBe('2 likely matches');
  });
});
