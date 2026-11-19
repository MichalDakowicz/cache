import { describe, expect, it } from 'vitest';
import { cardBlocks } from '../src/noteView/cardBlocks';
import { parseRows, serializeRows } from '../src/noteView/bodyBlocks';
import { tabText } from '../src/noteView/tabText';

const ids = () => {
  let n = 0;
  return () => ++n;
};

describe('tabText', () => {
  it('inserts a tab at the caret or over a selection', () => {
    expect(tabText('abc', 1, 1, false)).toEqual({ text: 'a\tbc', offset: 2 });
    expect(tabText('abc', 0, 3, false)).toEqual({ text: '	abc', offset: 1 });
  });
  it('Shift+Tab removes the tab before the caret, else the leading one', () => {
    expect(tabText('a\tb', 2, 2, true)).toEqual({ text: 'ab', offset: 1 });
    expect(tabText('\tabc', 3, 3, true)).toEqual({ text: 'abc', offset: 2 });
    expect(tabText('\tabc', 0, 0, true)).toEqual({ text: 'abc', offset: 0 });
  });
  it('Shift+Tab with no tab is nothing', () => {
    expect(tabText('abc', 2, 2, true)).toBeNull();
  });
});

describe('a leading tab in a note body', () => {
  it('stays a plain row and survives a round trip', () => {
    const body = '\tindented\n\t\n\t# x';
    const rows = parseRows(body, ids());
    expect(rows.every((r) => !r.check && !r.bullet && !r.ordered)).toBe(true);
    expect(serializeRows(rows)).toBe(body);
  });
  it('still reads an indented list as a list', () => {
    const [row] = parseRows('\t- item', ids());
    expect(row).toMatchObject({ bullet: true, level: 1, text: 'item' });
  });
  it('is prose on a card, not code or a list', () => {
    expect(cardBlocks('one\n\ttwo')).toEqual([{ kind: 'text', text: 'one\n\ttwo' }]);
    expect(cardBlocks('\ttwo\n\t- [ ] a')).toEqual([
      { kind: 'text', text: 'two' },
      { kind: 'checks', items: [{ text: 'a', done: false, level: 1 }] },
    ]);
  });
});

describe('tabText with a selection or a block marker', () => {
  it('keeps selected text and adds one tab at the start', () => {
    expect(tabText('hello', 1, 4, false)).toEqual({ text: '\thello', offset: 2 });
    expect(tabText('# hello', 3, 6, false, 2)).toEqual({ text: '# \thello', offset: 4 });
  });
  it('never goes before the marker', () => {
    expect(tabText('# x', 0, 0, false, 2)).toEqual({ text: '# \tx', offset: 3 });
  });
  it('Shift+Tab over a selection removes one tab at the start', () => {
    expect(tabText('\tabc', 2, 4, true)).toEqual({ text: 'abc', offset: 1 });
    expect(tabText('a\tbc', 2, 4, true)).toBeNull();
  });
});
