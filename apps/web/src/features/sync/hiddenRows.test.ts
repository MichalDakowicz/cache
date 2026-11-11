import { describe, expect, it, vi } from 'vitest';
import { hiddenRows, hideRow, showRow, subscribeHidden } from './hiddenRows';

describe('hiddenRows', () => {
  it('hides and shows a row, telling listeners with a new set each time', () => {
    const seen = vi.fn();
    const stop = subscribeHidden(seen);
    const before = hiddenRows();
    hideRow('a');
    expect(hiddenRows().has('a')).toBe(true);
    expect(hiddenRows()).not.toBe(before);
    showRow('a');
    expect(hiddenRows().has('a')).toBe(false);
    expect(seen).toHaveBeenCalledTimes(2);
    stop();
  });

  it('stays quiet when an unhidden row is shown', () => {
    const seen = vi.fn();
    const stop = subscribeHidden(seen);
    showRow('never');
    expect(seen).not.toHaveBeenCalled();
    stop();
  });
});
