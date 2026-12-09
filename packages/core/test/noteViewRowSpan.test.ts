import { describe, expect, it } from 'vitest';
import { parseRows, serializeRows } from '../src/noteView/bodyBlocks';
import { deleteRowSpan, orderRowSpan, rowSpanText } from '../src/noteView/rowSpan';

const ids = () => {
  let n = 0;
  return () => ++n;
};
const rowsOf = (body: string) => parseRows(body, ids());
const body = 'milk\n- [ ] eggs\n- [x] bread\n1. one\n2. two\n\nend';

describe('orderRowSpan', () => {
  it('turns a backward drag around and clamps to the rows', () => {
    const rows = rowsOf(body);
    const span = orderRowSpan(rows, { index: 4, col: 1 }, { index: 1, col: 99 });
    expect(span.from).toEqual({ index: 1, col: 4 });
    expect(span.to).toEqual({ index: 4, col: 1 });
    expect(orderRowSpan(rows, { index: 2, col: 3 }, { index: 2, col: 1 }).from.col).toBe(1);
  });
});

describe('rowSpanText', () => {
  const rows = rowsOf(body);

  it('brings the markers of rows taken from their start', () => {
    expect(rowSpanText(rows, { from: { index: 1, col: 0 }, to: { index: 4, col: 3 } })).toBe(
      '- [ ] eggs\n- [x] bread\n1. one\n2. two',
    );
  });

  it('brings only text for a row entered mid-text, and ends at a line end', () => {
    expect(rowSpanText(rows, { from: { index: 0, col: 2 }, to: { index: 1, col: 4 } })).toBe(
      'lk\n- [ ] eggs',
    );
  });

  it('starts on an empty line and ends before the first character of a row', () => {
    expect(rowSpanText(rows, { from: { index: 5, col: 0 }, to: { index: 6, col: 0 } })).toBe('\n');
  });

  it('keeps an empty list row in the middle', () => {
    const empty = rowsOf('a\n- [ ] \nb');
    expect(rowSpanText(empty, { from: { index: 0, col: 0 }, to: { index: 2, col: 1 } })).toBe(
      'a\n- [ ] \nb',
    );
  });
});

describe('rowSpanText edge cases', () => {
  it('is empty for a collapsed span, even at the start of a list row', () => {
    const rows = rowsOf('- [ ] eggs\nb');
    expect(rowSpanText(rows, { from: { index: 0, col: 0 }, to: { index: 0, col: 0 } })).toBe('');
    expect(rowSpanText(rows, { from: { index: 1, col: 1 }, to: { index: 1, col: 1 } })).toBe('');
  });

  it('brings the marker of bullets, ordered rows and indented rows taken from their start', () => {
    const rows = rowsOf('- one\n  - two\n2. three\n  1. four\nend');
    const text = rowSpanText(rows, { from: { index: 0, col: 0 }, to: { index: 4, col: 3 } });
    expect(text.split('\n')).toEqual(['- one', '  - two', '1. three', '  1. four', 'end']);
  });

  it('leaves out the marker of a list row entered mid-text', () => {
    const rows = rowsOf('a\n  - two\nb');
    expect(rowSpanText(rows, { from: { index: 1, col: 2 }, to: { index: 2, col: 1 } })).toBe(
      'o\nb',
    );
  });
});

describe('deleteRowSpan', () => {
  it('merges the first and last row into the first, keeping its kind', () => {
    const rows = rowsOf(body);
    const edit = deleteRowSpan(rows, { from: { index: 1, col: 2 }, to: { index: 4, col: 1 } });
    expect(serializeRows(edit.rows)).toBe('milk\n- [ ] egwo\n\nend');
    expect(edit.focus).toEqual({ id: rows[1]!.id, offset: 2 });
  });

  it('cuts inside one row', () => {
    const rows = rowsOf('hello world');
    const edit = deleteRowSpan(rows, { from: { index: 0, col: 5 }, to: { index: 0, col: 11 } });
    expect(serializeRows(edit.rows)).toBe('hello');
  });

  it('starts on an empty row and ends at the end of a row', () => {
    const rows = rowsOf('a\n\nb\nc');
    const edit = deleteRowSpan(rows, { from: { index: 1, col: 0 }, to: { index: 2, col: 1 } });
    expect(serializeRows(edit.rows)).toBe('a\n\nc');
  });

  it('leaves the input alone', () => {
    const rows = rowsOf('a\nb\nc');
    deleteRowSpan(rows, { from: { index: 0, col: 0 }, to: { index: 2, col: 1 } });
    expect(serializeRows(rows)).toBe('a\nb\nc');
  });

  it('leaves one empty row when every row goes', () => {
    const rows = rowsOf('a\nb\nc');
    const edit = deleteRowSpan(rows, { from: { index: 0, col: 0 }, to: { index: 2, col: 1 } });
    expect(edit.rows).toHaveLength(1);
    expect(serializeRows(edit.rows)).toBe('');
    expect(edit.focus).toEqual({ id: rows[0]!.id, offset: 0 });
  });

  it('changes nothing for a collapsed span', () => {
    const rows = rowsOf('ab\ncd');
    const edit = deleteRowSpan(rows, { from: { index: 1, col: 1 }, to: { index: 1, col: 1 } });
    expect(serializeRows(edit.rows)).toBe('ab\ncd');
  });

  it('leaves the rows alone when the span starts on a row that is not there', () => {
    const rows = rowsOf('a\nb');
    const edit = deleteRowSpan(rows, { from: { index: 5, col: 0 }, to: { index: 6, col: 0 } });
    expect(edit.rows).toBe(rows);
    expect(edit.focus).toBeUndefined();
  });
});
