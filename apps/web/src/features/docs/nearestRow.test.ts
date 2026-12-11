import { describe, expect, it } from 'vitest';
import { nearestRow, tableEnd } from './nearestRow';

const boxes = [
  { row: 0, top: 10, bottom: 30 },
  { row: 1, top: 50, bottom: 70 },
];

describe('nearestRow', () => {
  it('picks the row a gap click is closest to', () => {
    expect(nearestRow(boxes, 35)?.row).toBe(0);
    expect(nearestRow(boxes, 45)?.row).toBe(1);
  });
  it('takes the first row for a click above the doc', () => {
    expect(nearestRow(boxes, 0)?.row).toBe(0);
  });
  it('is null below the last row and for an empty doc', () => {
    expect(nearestRow(boxes, 80)).toBeNull();
    expect(nearestRow([], 5)).toBeNull();
  });
});

describe('tableEnd', () => {
  const span = (lines: string[]) => ({ start: 0, end: lines.length, aligns: [null] as (null)[] });
  it('uses the header of a header-only table, not the separator', () => {
    const lines = ['| head |', '| --- |'];
    expect(tableEnd(lines, span(lines))).toEqual({ row: 0, col: 6 });
  });
  it('ends at the last cell the header has columns for', () => {
    const lines = ['| h |', '| --- |', '| shown | extra |'];
    expect(tableEnd(lines, span(lines))).toEqual({ row: 2, col: 7 });
  });
});
