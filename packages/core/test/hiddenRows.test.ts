import { describe, expect, it, vi } from 'vitest';
import { createHiddenRows } from '../src/sync/hiddenRows';

describe('hiddenRows', () => {
  it('hides and shows a row, telling listeners with a new set each time', () => {
    const rows = createHiddenRows();
    const seen = vi.fn();
    const stop = rows.subscribe(seen);
    const before = rows.ids();
    rows.hide('a');
    rows.hide('b');
    expect([...rows.ids()]).toEqual(['a', 'b']);
    expect(rows.ids()).not.toBe(before);
    rows.show('a');
    expect([...rows.ids()]).toEqual(['b']);
    expect(seen).toHaveBeenCalledTimes(3);
    stop();
  });

  it('stays quiet when an unhidden row is shown or nothing is hidden to clear', () => {
    const rows = createHiddenRows();
    const seen = vi.fn();
    rows.subscribe(seen);
    rows.show('never');
    rows.clear();
    expect(seen).not.toHaveBeenCalled();
  });

  it('clears every hidden row at once', () => {
    const rows = createHiddenRows();
    rows.hide('c');
    rows.clear();
    expect(rows.ids().size).toBe(0);
  });
});
