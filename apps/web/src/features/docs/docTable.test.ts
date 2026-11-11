import { describe, expect, it } from 'vitest';
import { enter, backspace, forwardDelete } from './docEdit';
import { classify } from './docLines';
import { pasteTable, tableTab } from './docTable';
import {
  cellShown,
  findTables,
  pipeRanges,
  separatorAligns,
  splitRow,
  tsvToTable,
} from '../../lib/mdTable';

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
  it('shows pipes faintly', () => {
    expect(pipeRanges('| a | b |')).toEqual([
      [0, 1],
      [4, 5],
      [8, 9],
    ]);
  });
});

describe('table editing', () => {
  it('Tab moves cell to cell, skips the separator and adds a row at the end', () => {
    const t1 = tableTab(TABLE, 0, 2, false)!;
    expect(t1).toMatchObject({ row: 0, col: 6 });
    expect(tableTab(TABLE, 0, 6, false)).toMatchObject({ row: 2, col: 2 });
    expect(tableTab(TABLE, 2, 6, false)!.lines).toEqual([...TABLE, '|  |  |']);
    expect(tableTab(TABLE, 2, 6, false)).toMatchObject({ row: 3, col: 2 });
    expect(tableTab(TABLE, 0, 2, true)).toBeNull();
  });
  it('Shift+Tab goes back across rows', () => {
    expect(tableTab(TABLE, 2, 2, true)).toMatchObject({ row: 0, col: 6 });
    const two = [...TABLE, '| 3 | 4 |'];
    expect(tableTab(two, 3, 2, true)).toMatchObject({ row: 2, col: 6 });
    expect(tableTab(two, 2, 2, true)).toMatchObject({ row: 0, col: 6 });
  });
  it('Enter adds a row below, from the header below the separator, and an empty last row ends the table', () => {
    expect(enter(TABLE, 2, 3)).toMatchObject({ lines: [...TABLE, '|  |  |'], row: 3, col: 2 });
    expect(enter(TABLE, 0, 3).lines).toEqual([TABLE[0], TABLE[1], '|  |  |', TABLE[2]]);
    const open = [...TABLE, '|  |  |'];
    expect(enter(open, 3, 2)).toEqual({ lines: [...TABLE, ''], row: 3, col: 0 });
  });
  it('a typed header line expands on Enter', () => {
    expect(enter(['| a | b |'], 0, 9)).toEqual({
      lines: ['| a | b |', '| --- | --- |', '|  |  |'],
      row: 2,
      col: 2,
    });
    expect(enter(['| a |'], 0, 5).lines).toEqual(['| a |', '', '']);
  });
  it('/table inserts a 2x2 table', () => {
    expect(enter(['/table'], 0, 6)).toEqual({
      lines: ['|  |  |', '| --- | --- |', '|  |  |'],
      row: 0,
      col: 2,
    });
  });
  it('Backspace and Delete never join table rows', () => {
    expect(backspace(TABLE, 2)).toMatchObject({ lines: TABLE });
    expect(backspace([...TABLE, '|  |  |'], 3)).toMatchObject({ lines: TABLE, row: 2 });
    expect(forwardDelete(TABLE, 0)).toBeNull();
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
