import { describe, expect, it } from 'vitest';
import { findInLines, snippetAround } from './findInLines';

describe('findInLines', () => {
  it('finds a word case-insensitively and says where', () => {
    const [m] = findInLines(['Buy milk', 'call Bob about MILK'], 'milk');
    expect(m).toMatchObject({ line: 0, start: 4, end: 8, snippet: 'Buy milk' });
  });

  it('gives one row per matching line, in order, over several lines', () => {
    const found = findInLines(['a milk', 'nothing', 'milk milk', '', 'Milk'], 'milk');
    expect(found.map((m) => m.line)).toEqual([0, 2, 4]);
    expect(found[1]).toMatchObject({ start: 0, end: 4 });
  });

  it('takes the query as plain text, not a pattern', () => {
    expect(findInLines(['a.b', 'axb', '(x)'], 'a.b').map((m) => m.line)).toEqual([0]);
    expect(findInLines(['f(x)', 'fx'], '(x)').map((m) => m.line)).toEqual([0]);
  });

  it('finds nothing for an empty query or no match', () => {
    expect(findInLines(['milk'], '   ')).toEqual([]);
    expect(findInLines(['milk'], 'bread')).toEqual([]);
  });

  it('searches every note, including one kept out of AI (nothing filters here)', () => {
    expect(findInLines(['secret plan'], 'plan')).toHaveLength(1);
  });

  it('keeps long lines short around the match', () => {
    const line = `${'x'.repeat(200)} needle ${'y'.repeat(200)}`;
    const [m] = findInLines([line], 'needle');
    expect(m!.snippet.startsWith('…')).toBe(true);
    expect(m!.snippet.endsWith('…')).toBe(true);
    expect(m!.snippet).toContain('needle');
    expect(m!.snippet.length).toBeLessThan(140);
  });

  it('does not mark a snippet that was not cut', () => {
    expect(snippetAround('short line', 0, 5)).toBe('short line');
  });
});
