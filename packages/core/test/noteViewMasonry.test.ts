import { describe, expect, it } from 'vitest';
import { columnsFor, columnWidth, placeCards } from '../src/noteView/masonry';

describe('columnsFor', () => {
  it('fits as many 240 px columns as possible, at most 4', () => {
    expect(columnsFor(100, 240, 4, 12)).toBe(1);
    expect(columnsFor(240, 240, 4, 12)).toBe(1);
    expect(columnsFor(492, 240, 4, 12)).toBe(2);
    expect(columnsFor(1400, 240, 4, 12)).toBe(4);
    expect(columnsFor(0)).toBe(1);
  });
  it('splits the width into equal columns', () => {
    expect(columnWidth(492, 2, 12)).toBe(240);
  });
});

describe('placeCards', () => {
  it('fills row by row when heights are equal', () => {
    const { positions, height } = placeCards([10, 10, 10, 10, 10], 2, 100, 4);
    expect(positions.map((p) => [p.x, p.y])).toEqual([
      [0, 0],
      [104, 0],
      [0, 14],
      [104, 14],
      [0, 28],
    ]);
    expect(height).toBe(38);
  });
  it('sends cards after a tall one to the other columns', () => {
    const { positions } = placeCards([100, 10, 10, 10], 2, 50, 0);
    expect(positions.map((p) => p.x)).toEqual([0, 50, 50, 50]);
    expect(positions[3]?.y).toBe(20);
  });
  it('breaks ties to the left', () => {
    const { positions } = placeCards([10, 10, 10], 3, 10, 0);
    expect(positions.map((p) => p.x)).toEqual([0, 10, 20]);
  });
  it('stacks in one column', () => {
    const { positions, height } = placeCards([10, 20], 1, 80, 4);
    expect(positions).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 14 },
    ]);
    expect(height).toBe(34);
  });
  it('handles no cards', () => {
    expect(placeCards([], 3, 80, 12)).toEqual({ positions: [], height: 0 });
  });
});
