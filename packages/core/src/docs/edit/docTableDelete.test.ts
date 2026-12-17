import { describe, expect, it } from 'vitest';
import { backspace } from './docEdit';
import { cellKey } from './docCell';
import { removeEmptyTable, tableDelete } from './docTableDelete';

const TABLE = ['| a | b |', '| --- | --- |', '| 1 | 2 |'];
const EMPTY = ['|  |  |', '| --- | --- |'];
const key = (k: string) => ({
  key: k,
  shift: false,
  collapsed: true,
  start: 0,
  top: true,
  bottom: true,
});

describe('removing an empty table', () => {
  it('replaces header and separator with one empty line', () => {
    expect(removeEmptyTable(['x', ...EMPTY, 'y'], 1, 0)).toEqual({
      lines: ['x', '', 'y'],
      row: 1,
      col: 0,
    });
    expect(cellKey(key('backspace'), EMPTY, 0, 0)).toMatchObject({ lines: [''], row: 0 });
  });
  it('only for a first header cell, an empty header and no body rows', () => {
    expect(removeEmptyTable(EMPTY, 0, 1)).toBeNull();
    expect(removeEmptyTable([...EMPTY, '|  |  |'], 0, 0)).toBeNull();
    expect(removeEmptyTable(['| a |  |', '| --- | --- |'], 0, 0)).toBeNull();
    expect(removeEmptyTable(TABLE, 2, 0)).toBeNull();
  });
});

describe('selecting then deleting a table from the line beside it', () => {
  const below = [...TABLE, '', 'after'];
  const above = ['before', '', ...TABLE];
  it('the first Backspace below selects without changing text', () => {
    expect(tableDelete(below, 3, 'backspace', -1)).toEqual({ sel: 0, edit: null });
    expect(backspace(below, 3)).toBeNull();
  });
  it('the second removes the table and keeps the empty line with the caret', () => {
    expect(tableDelete(below, 3, 'backspace', 0)).toEqual({
      sel: -1,
      edit: { lines: ['', 'after'], row: 0, col: 0 },
    });
    expect(tableDelete(below, 3, 'delete', 0)!.edit!.lines).toEqual(['', 'after']);
  });
  it('Delete above selects, a second Delete removes, caret stays on the line', () => {
    expect(tableDelete(above, 1, 'delete', -1)).toEqual({ sel: 2, edit: null });
    expect(tableDelete(above, 1, 'delete', 2)).toEqual({
      sel: -1,
      edit: { lines: ['before', ''], row: 1, col: 0 },
    });
  });
  it('other keys, text lines and stale selections are not ours', () => {
    expect(tableDelete(below, 3, 'arrowup', 0)).toBeNull();
    expect(tableDelete(below, 3, 'delete', -1)).toBeNull();
    expect(tableDelete([...TABLE, 'text'], 3, 'backspace', -1)).toBeNull();
    expect(tableDelete(['', 'x'], 0, 'backspace', 0)).toBeNull();
  });
});
