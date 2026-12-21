import { describe, expect, it } from 'vitest';
import { insertImageLines } from './docImageInsert';
import { serializeImageToken } from './tokens';

const token = (n: number) =>
  serializeImageToken({
    id: `0000000${n}-0000-4000-8000-000000000000`,
    place: 'text',
    caption: '',
  });
const T = token(1);
const at = (lines: string[], row: number, col: number) =>
  insertImageLines(lines, { row, col }, [T]).lines;

describe('image lines put into a doc', () => {
  it('go on a line of their own at the caret', () => {
    expect(at(['hello'], 0, 2)).toEqual(['he', T, 'llo']);
    expect(insertImageLines(['# T'], { row: 0, col: 3 }, [T])).toEqual({
      lines: ['# T', T, ''],
      row: 2,
      col: 0,
    });
    expect(at(['# T'], 0, 2)[0]).toBe(T);
    expect(insertImageLines(['x', ''], null, [T])).toEqual({ lines: ['x', T], row: -1, col: 0 });
    expect(at(['```', 'a', '```'], 1, 0)).toEqual(['```', 'a', '```', T, '']);
  });

  it('never split a table: after its last row, from the header or a body row', () => {
    const table = ['| a | b |', '|---|---|', '| 1 | 2 |', '| 3 | 4 |'];
    expect(at(table, 0, 9)).toEqual([...table, T, '']);
    expect(at(table, 2, 9)).toEqual([...table, T, '']);
  });

  it('never go inside a code fence, from its opening line or its body', () => {
    const fence = ['```', 'code', '```', 'after'];
    expect(at(fence, 0, 3)).toEqual(['```', 'code', '```', T, 'after']);
    expect(at(fence, 1, 4)).toEqual(['```', 'code', '```', T, 'after']);
  });

  it('leave no stray blank line from an empty caret line, and fill an empty doc', () => {
    expect(at(['a', '', 'b'], 1, 0)).toEqual(['a', T, 'b']);
    expect(insertImageLines([''], null, [T]).lines).toEqual([T]);
  });

  it('go above a code fence that is never closed, with or without a caret', () => {
    const open = ['a', '```', 'code', 'more'];
    expect(at(open, 2, 0)).toEqual(['a', T, '```', 'code', 'more']);
    expect(at(open, 1, 3)).toEqual(['a', T, '```', 'code', 'more']);
    expect(insertImageLines(open, null, [T]).lines).toEqual(['a', T, '```', 'code', 'more']);
  });
});
