import { describe, expect, it } from 'vitest';
import { withResults } from '../../lib/palette';
import { inItemEntries } from './inItemEntries';

describe('inItemEntries', () => {
  const matches = [
    { line: 0, start: 0, end: 4, snippet: 'milk first' },
    { line: 3, start: 2, end: 6, snippet: 'a milk' },
  ];

  it('is a group named for what is open, one row per match, in order', () => {
    const doc = inItemEntries('doc', matches);
    expect(doc.map((e) => [e.id, e.group, e.label])).toEqual([
      ['in:0', 'In this doc', 'milk first'],
      ['in:1', 'In this doc', 'a milk'],
    ]);
    expect(inItemEntries('note', matches)[0]?.group).toBe('In this note');
  });

  it('leads, with the usual groups following', () => {
    const rest = withResults(
      [{ id: 'lock', group: 'Actions', icon: 'lock', label: 'Lock now' }],
      [],
    );
    const all = [...inItemEntries('note', matches), ...rest];
    expect(all[0]?.group).toBe('In this note');
    expect(all.at(-1)?.group).toBe('Actions');
  });
});
