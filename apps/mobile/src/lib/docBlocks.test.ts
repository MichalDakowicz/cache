import { classify } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { blockOfRow, docBlocks, realignIds } from './docBlocks';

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
