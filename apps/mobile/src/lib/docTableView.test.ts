import { describe, expect, it } from 'vitest';
import { tableView } from './docTableView';

describe('tableView', () => {
  const lines = ['| Name | Qty |', '| :--- | ---: |', '| a\\|b | 2 |', '| | |'];
  const view = tableView(lines, 0, 4);
  it('drops the separator row and unescapes pipes', () => {
    expect(view.rows.map((r) => r.row)).toEqual([0, 2, 3]);
    expect(view.rows[1]!.cells).toEqual(['a|b', '2']);
    expect(view.aligns).toEqual(['left', 'right']);
  });
  it('sizes columns within bounds', () => {
    expect(view.widths.every((w) => w >= 88 && w <= 240)).toBe(true);
  });
  it('pads missing cells', () => {
    expect(view.rows[2]!.cells).toEqual(['', '']);
  });
});
