import { describe, expect, it } from 'vitest';
import { deleteSpan, insertText, orderSpan, spanText, spansLines } from './docSpan';

const lines = ['# Title', '', 'one two', 'three'];

describe('orderSpan', () => {
  it('keeps a forward drag', () => {
    expect(orderSpan(lines, { row: 0, col: 2 }, { row: 2, col: 3 })).toEqual({
      from: { row: 0, col: 2 },
      to: { row: 2, col: 3 },
    });
  });

  it('turns a backward drag around', () => {
    const span = orderSpan(lines, { row: 3, col: 1 }, { row: 2, col: 4 });
    expect(span.from).toEqual({ row: 2, col: 4 });
    expect(span.to).toEqual({ row: 3, col: 1 });
  });

  it('orders two ends on one line by column and clamps to the lines', () => {
    const span = orderSpan(lines, { row: 2, col: 99 }, { row: 2, col: 1 });
    expect(span.from.col).toBe(1);
    expect(span.to.col).toBe(7);
    expect(spansLines(span)).toBe(false);
    const gone = orderSpan(lines, { row: 9, col: 9 }, { row: 3, col: 5 });
    expect(gone.from).toEqual(gone.to);
  });
});

describe('spanText', () => {
  it('reads inside one line', () => {
    expect(spanText(lines, { from: { row: 2, col: 4 }, to: { row: 2, col: 7 } })).toBe('two');
  });

  it('joins lines with line breaks, including an empty line it starts on', () => {
    expect(spanText(lines, { from: { row: 1, col: 0 }, to: { row: 3, col: 2 } })).toBe(
      '\none two\nth',
    );
  });

  it('ends at the end of a line', () => {
    expect(spanText(lines, { from: { row: 0, col: 2 }, to: { row: 2, col: 7 } })).toBe(
      'Title\n\none two',
    );
  });
});

describe('deleteSpan', () => {
  it('cuts inside one line', () => {
    expect(deleteSpan(lines, { from: { row: 2, col: 3 }, to: { row: 2, col: 7 } })).toEqual({
      lines: ['# Title', '', 'one', 'three'],
      row: 2,
      col: 3,
    });
  });

  it('merges the first and last line', () => {
    expect(deleteSpan(lines, { from: { row: 0, col: 2 }, to: { row: 3, col: 2 } })).toEqual({
      lines: ['# ree'],
      row: 0,
      col: 2,
    });
  });

  it('starts on an empty line and ends at the end of a line', () => {
    expect(deleteSpan(lines, { from: { row: 1, col: 0 }, to: { row: 2, col: 7 } })).toEqual({
      lines: ['# Title', '', 'three'],
      row: 1,
      col: 0,
    });
  });

  it('leaves the input alone', () => {
    const before = lines.slice();
    deleteSpan(lines, { from: { row: 0, col: 0 }, to: { row: 3, col: 5 } });
    expect(lines).toEqual(before);
  });
});

describe('insertText', () => {
  it('types into the caret', () => {
    expect(insertText({ lines: ['ab'], row: 0, col: 1 }, 'X')).toEqual({
      lines: ['aXb'],
      row: 0,
      col: 2,
    });
  });

  it('makes lines of line breaks and lands the caret after the text', () => {
    expect(insertText({ lines: ['ab'], row: 0, col: 1 }, 'x\r\ny\nz')).toEqual({
      lines: ['ax', 'y', 'zb'],
      row: 2,
      col: 1,
    });
  });
});
