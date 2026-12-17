import { classify } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { blockOfRow, docBlocks, realignIds, remapActive } from './docBlocks';

const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('docBlocks', () => {
  it('puts the meta line after the first block and groups a table', () => {
    const lines = ['# T', 'a', '| a | b |', '| --- | --- |', '| 1 | 2 |', 'z'];
    const blocks = docBlocks(classify(lines), ids(lines.length));
    expect(blocks.map((b) => b.kind)).toEqual(['line', 'meta', 'line', 'table', 'line']);
    expect(blocks[3]).toMatchObject({ start: 2, end: 5 });
    expect(blockOfRow(blocks, 4)).toBe(3);
    expect(blockOfRow(blocks, 5)).toBe(4);
  });

  it('keeps the meta line under the title when an image stands above it', () => {
    const image = '![](cache-image:11111111-1111-4111-8111-111111111111)';
    const kinds = (lines: string[]) =>
      docBlocks(classify(lines), ids(lines.length)).map((b) => b.kind);
    expect(kinds([image, '# T', 'a'])).toEqual(['line', 'line', 'meta', 'line']);
    expect(kinds([image])).toEqual(['line', 'meta']);
  });
});

describe('realignIds', () => {
  const run = (old: string[], next: string[]) => {
    let n = 100;
    return realignIds(old, ids(old.length), next, () => ++n);
  };
  it('gives a new line below Enter a new id and keeps the rest', () => {
    expect(run(['a', 'b', 'c'], ['a', 'b', '', 'c'])).toEqual([1, 2, 101, 3]);
  });
  it('splitting mid-line keeps the first half on the old id', () => {
    expect(run(['a', 'bc', 'd'], ['a', 'b', 'c', 'd'])).toEqual([1, 2, 101, 3]);
  });
  it('joining lines keeps the upper id', () => {
    expect(run(['a', 'b', 'c'], ['ab', 'c'])).toEqual([1, 3]);
  });
  it('an unchanged text keeps every id', () => {
    expect(run(['a', 'b'], ['a', 'b'])).toEqual([1, 2]);
  });
});

describe('remapActive', () => {
  const remap = (old: string[], next: string[], row: number, cell = -1) =>
    remapActive({ row, cell }, old, next);
  const table = ['| a | b |', '| --- | --- |', '| 1 | 2 |'];
  it('follows the caret line when lines above it are added or removed', () => {
    expect(remap(['a', 'b', 'c'], ['x', 'y', 'a', 'b', 'c'], 1)).toEqual({ row: 3, cell: -1 });
    expect(remap(['a', 'b', 'c'], ['b', 'c'], 1)).toEqual({ row: 0, cell: -1 });
    expect(remap(['a', ...table], ['z', 'a', ...table], 3, 1)).toEqual({ row: 4, cell: 1 });
  });
  it('drops the caret when its own line changed or is gone', () => {
    expect(remap(['a', 'b', 'c'], ['a', 'B', 'c'], 1)).toBeNull();
    expect(remap(['a', 'b', 'c'], ['a', 'c'], 1)).toBeNull();
    expect(remapActive(null, ['a'], ['b'])).toBeNull();
  });
  it('drops a cell caret when its row no longer draws as a table', () => {
    expect(remap(table, ['| a | b |', '| 1 | 2 |'], 2, 0)).toBeNull();
  });
  it('drops a cell caret past the columns its table still shows', () => {
    expect(
      remap(
        ['| a | b | c |', '| --- | --- | --- |', '| 1 | 2 | 3 |'],
        table.slice(0, 2).concat('| 1 | 2 | 3 |'),
        2,
        2,
      ),
    ).toBeNull();
  });
  it('drops the caret when a line that reads the same now draws another way', () => {
    expect(remap(['a', '- x', 'b'], ['```', '- x', 'b'], 1)).toBeNull();
  });
  it('drops the caret on a line amid edits on both sides, where it may be another line', () => {
    expect(remap(['a', 'x', 'b', 'x', 'c'], ['A', 'x', 'C'], 3)).toBeNull();
    expect(remap(['a', 'x', 'b'], ['A', 'x', 'B'], 1)).toBeNull();
  });
});
