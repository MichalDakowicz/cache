import { describe, expect, it } from 'vitest';
import { enter, backspace, forwardDelete } from './docEdit';
import { classify } from './docLines';
import { cellKey, spotAt } from './docCell';
import { pasteTable, tableEnter, tableLeave, tableTab, tableVertical } from './docTable';
import {
  cellColumn,
  cellOffset,
  cellShown,
  cellValue,
  escapeCell,
  findTables,
  separatorAligns,
  setCell,
  splitRow,
  tsvToTable,
} from './mdTable';

const TABLE = ['| a | b |', '| --- | :-: |', '| 1 | 2 |'];

describe('splitRow', () => {
  it('reads cells with or without outer pipes and escaped pipes', () => {
    expect(splitRow('| a | b |').map((c) => c.text)).toEqual(['a', 'b']);
    expect(splitRow('a | b').map((c) => c.text)).toEqual(['a', 'b']);
    expect(splitRow('| a \\| x | b |').map((c) => c.text)).toEqual(['a \\| x', 'b']);
    expect(splitRow('|  |  |').map((c) => [c.text, c.from])).toEqual([
      ['', 2],
      ['', 5],
    ]);
    expect(cellShown('a \\| x')).toBe('a | x');
  });
});

describe('tables in lines', () => {
  it('reads alignment from the separator', () => {
    expect(separatorAligns('|:--|:-:|--:|---|')).toEqual(['left', 'center', 'right', null]);
    expect(separatorAligns('| a | b |')).toBeNull();
  });
  it('finds a table and marks its lines', () => {
    const lines = ['text', ...TABLE, '', 'after | pipe'];
    const infos = classify(lines);
    expect(infos.map((i) => i.kind)).toEqual(['p', 'table', 'table', 'table', 'blank', 'p']);
    expect(infos[3]!.table).toBe(1);
    expect(
      findTables(
        lines,
        infos.map((i) => i.kind !== 'blank'),
      )[0],
    ).toMatchObject({ start: 1, end: 4 });
  });
  it('needs matching column counts and keeps code out', () => {
    expect(classify(['| a | b |', '| --- |']).every((i) => i.kind === 'p')).toBe(true);
    expect(classify(['```', ...TABLE, '```']).some((i) => i.kind === 'table')).toBe(false);
  });
});

describe('table editing', () => {
  it('Tab moves cell to cell, skips the separator and adds a row at the end', () => {
    expect(tableTab(TABLE, 0, 0, false)).toMatchObject({ row: 0, col: 7 });
    expect(tableTab(TABLE, 0, 1, false)).toMatchObject({ row: 2, col: 3 });
    expect(tableTab(TABLE, 2, 1, false)!.lines).toEqual([...TABLE, '|  |  |']);
    expect(tableTab(TABLE, 2, 1, false)).toMatchObject({ row: 3, col: 2 });
    expect(tableTab(TABLE, 0, 0, true)).toBeNull();
  });
  it('Shift+Tab goes back across rows', () => {
    expect(tableTab(TABLE, 2, 0, true)).toMatchObject({ row: 0, col: 7 });
    const two = [...TABLE, '| 3 | 4 |'];
    expect(tableTab(two, 3, 0, true)).toMatchObject({ row: 2, col: 7 });
  });
  it('Enter adds a row below, from the header below the separator, and an empty last row ends the table', () => {
    expect(tableEnter(TABLE, 2)).toMatchObject({ lines: [...TABLE, '|  |  |'], row: 3, col: 2 });
    expect(tableEnter(TABLE, 0)!.lines).toEqual([TABLE[0], TABLE[1], '|  |  |', TABLE[2]]);
    const open = [...TABLE, '|  |  |'];
    expect(tableEnter(open, 3)).toEqual({ lines: [...TABLE, ''], row: 3, col: 0 });
  });
  it('a typed header line expands on Enter', () => {
    expect(enter(['| a | b |'], 0, 9)).toEqual({
      lines: ['| a | b |', '| --- | --- |', '|  |  |'],
      row: 2,
      col: 2,
    });
    expect(enter(['| a |'], 0, 5).lines).toEqual(['| a |', '']);
  });
  it('/table inserts a 2x2 table', () => {
    expect(enter(['/table'], 0, 6)).toEqual({
      lines: ['|  |  |', '| --- | --- |', '|  |  |'],
      row: 0,
      col: 2,
    });
  });

  it('Backspace removes an empty body row only', () => {
    const open = [...TABLE, '|  |  |'];
    expect(cellKey(key('backspace'), open, 3, 0)).toMatchObject({ lines: TABLE, row: 2, col: 7 });
    expect(cellKey(key('backspace'), TABLE, 2, 0)).toBeUndefined();
    expect(backspace([...TABLE, ''], 3)).toBeNull();
    expect(backspace([...TABLE, 'text'], 3)).toBeNull();
    expect(forwardDelete(['', ...TABLE], 0)).toBeNull();
  });
  it('arrows and Escape leave the table at its edges', () => {
    expect(tableVertical(TABLE, 2, 1, true)).toEqual({ lines: [...TABLE, ''], row: 3, col: 0 });
    expect(tableVertical(['x', ...TABLE, 'y'], 3, 0, true)).toMatchObject({ row: 4, col: 0 });
    expect(tableVertical(['x', ...TABLE], 1, 0, false)).toMatchObject({ row: 0, col: 1 });
    expect(tableVertical(TABLE, 0, 0, false)).toBeNull();
    expect(tableVertical(TABLE, 0, 1, true)).toMatchObject({ row: 2, col: 7 });
    expect(tableLeave(TABLE, 1).row).toBe(3);
  });

  it('only moves between rows when the caret is on the matching visual edge', () => {
    expect(cellKey({ ...key('arrowdown'), bottom: false }, TABLE, 0, 0)).toBeUndefined();
    expect(cellKey({ ...key('arrowup'), top: false }, TABLE, 2, 0)).toBeUndefined();
    expect(cellKey(key('arrowdown'), TABLE, 0, 0)).toMatchObject({ row: 2, col: 3 });
    expect(cellKey(key('arrowup'), TABLE, 2, 0)).toMatchObject({ row: 0, col: 3 });
  });

  it('maps a column to a cell and back', () => {
    expect(spotAt(TABLE, 2, 7)).toEqual({ row: 2, cell: 1, offset: 1 });
    expect(spotAt(TABLE, 1, 2)).toMatchObject({ row: 2, cell: 0 });
    expect(spotAt(['text'], 0, 2)).toEqual({ row: 0, cell: -1, offset: 2 });
    expect(cellOffset('| a | b |', 1, 7)).toBe(1);
    expect(cellColumn('| a | b |', 1, 1)).toBe(7);
  });
  it('rewrites only the edited cell and escapes pipes', () => {
    expect(setCell('| a | b |', 1, 'x|y')).toBe('| a | x\\|y |');
    expect(setCell('|a|b|', 0, 'a')).toBe('|a|b|');
    expect(setCell('| a |', 2, 'z')).toBe('| a |  | z |');
    expect(setCell('| a | b |', 0, '')).toBe('|  | b |');
  });
  it('keeps the cell count when a boundary cell is emptied', () => {
    for (const line of ['a | b', '| a | b', 'a | b |', '| a | b |', 'a | b | c']) {
      const n = splitRow(line).length;
      for (let i = 0; i < n; i++) {
        const out = setCell(line, i, '');
        expect(splitRow(out)).toHaveLength(n);
        expect(cellValue(out, i)).toBe('');
        expect(splitRow(out).filter((_, k) => k !== i).map((c) => c.text)).toEqual(
          splitRow(line).filter((_, k) => k !== i).map((c) => c.text),
        );
      }
    }
    expect(setCell('a | b', 0, '')).toBe('|  | b');
    expect(setCell('a | b', 1, 'x')).toBe('a | x ');
  });
  it('round-trips backslashes and pipes without adding a delimiter', () => {
    const values = ['x|y', 'a\\', '\\\\|b', 'c:\\dir', '|', 'a | b', ''];
    for (const line of ['| a | b |', 'a | b']) {
      for (const v of values) {
        for (const i of [0, 1]) {
          const out = setCell(line, i, v);
          expect(splitRow(out)).toHaveLength(2);
          expect(cellValue(out, i)).toBe(v);
          expect(cellValue(out, 1 - i)).toBe(cellValue(line, 1 - i));
        }
      }
    }
    expect(escapeCell('a\\\\|')).toBe('a\\\\\\|');
    expect(cellShown('a\\\\\\|')).toBe('a\\\\|');
    expect(cellShown('c:\\dir')).toBe('c:\\dir');
  });
});

describe('pasting spreadsheet text', () => {
  it('turns tabs into a table and escapes pipes', () => {
    expect(tsvToTable('a\tb\n1\tx|y\n')).toEqual(['| a | b |', '| --- | --- |', '| 1 | x\\|y |']);
    expect(tsvToTable('a\tb')).toBeNull();
    expect(tsvToTable('a\nb')).toBeNull();
  });
  it('replaces an empty line, else goes below with a gap', () => {
    const tsv = 'a\tb\n1\t2';
    expect(pasteTable([''], 0, 0, 0, tsv)!.lines).toHaveLength(3);
    const below = pasteTable(['hi'], 0, 2, 2, tsv)!;
    expect(below.lines.slice(0, 2)).toEqual(['hi', '']);
    expect(below.row).toBe(4);
  });
});

const key = (k: string) => ({
  key: k,
  shift: false,
  collapsed: true,
  start: 0,
  top: true,
  bottom: true,
});

describe('tsvToTable only takes real grids', () => {
  it('needs the same 2+ columns on every row', () => {
    expect(tsvToTable('a\tb\nc')).toBeNull();
    expect(tsvToTable('a\tb\nc\td\te')).toBeNull();
    expect(tsvToTable('a\tb\n\nc\td')).toBeNull();
    expect(tsvToTable('a\tb\n\t')?.length).toBe(3);
    expect(tsvToTable('\tx\ty\n1\t2\t3')?.length).toBe(3);
  });
  it('leaves indented prose alone', () => {
    expect(tsvToTable('\tfirst\n\tsecond')).toBeNull();
    expect(tsvToTable('intro\n\tindented\n\tmore')).toBeNull();
  });
});
