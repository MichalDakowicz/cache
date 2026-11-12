import { describe, expect, it } from 'vitest';
import { qrShape } from './qrSvg';

const grid = (rows: string[]) => (r: number, c: number) => rows[r]?.[c] === '#';

describe('qrShape', () => {
  it('joins a run of dark modules into one rectangle, shifted by the margin', () => {
    const shape = qrShape(3, grid(['##.', '...', '..#']), 4);
    expect(shape.size).toBe(11);
    expect(shape.path).toBe('M4 4h2v1h-2zM6 6h1v1h-1z');
  });
  it('splits runs at light modules and draws nothing for an empty grid', () => {
    expect(qrShape(4, grid(['#.##']), 0).path).toBe('M0 0h1v1h-1zM2 0h2v1h-2z');
    expect(qrShape(2, () => false).path).toBe('');
  });
});
