import { describe, expect, it } from 'vitest';
import { followRow } from './followLine';

describe('the row a doc picture follows', () => {
  const mark = { row: 1, line: 11 };

  it('is the end when the caret line had no id', () => {
    expect(followRow({ row: 1, line: undefined }, [10, 11, 12], false, true)).toBeNull();
  });

  it('is where the line is now when lines shifted', () => {
    expect(followRow(mark, [10, 11, 12], false, true)).toBe(1);
    expect(followRow(mark, [9, 10, 11, 12], false, true)).toBe(2);
  });

  it('is the end when the line is gone', () => {
    expect(followRow(mark, [10, 12], false, true)).toBeNull();
  });

  it('is the end when the editor is gone and another one holds the doc', () => {
    expect(followRow(mark, [10, 11, 12], true, true)).toBeNull();
  });

  it('is the old row when the editor is gone and nobody holds the doc', () => {
    expect(followRow(mark, [10, 11, 12], true, false)).toBe(1);
  });
});
