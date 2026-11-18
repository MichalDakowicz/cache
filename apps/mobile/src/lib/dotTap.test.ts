import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDotTap } from './dotTap';

afterEach(() => vi.useRealTimers());

describe('tapping the status dot', () => {
  it('shows the caption first and acts on the second tap', () => {
    const show = vi.fn();
    const act = vi.fn();
    const dot = createDotTap(show, act);
    dot.tap();
    expect(show).toHaveBeenLastCalledWith(true);
    expect(act).not.toHaveBeenCalled();
    dot.tap();
    expect(show).toHaveBeenLastCalledWith(false);
    expect(act).toHaveBeenCalledTimes(1);
  });

  it('takes the caption away by itself, and the next tap shows it again', () => {
    vi.useFakeTimers();
    const show = vi.fn();
    const act = vi.fn();
    const dot = createDotTap(show, act, 1000);
    dot.tap();
    vi.advanceTimersByTime(1000);
    expect(show).toHaveBeenLastCalledWith(false);
    dot.tap();
    expect(act).not.toHaveBeenCalled();
    expect(show).toHaveBeenLastCalledWith(true);
  });
});
