import { afterEach, describe, expect, it, vi } from 'vitest';
import { openMergeWindow } from './mergeWindow';

afterEach(() => vi.useRealTimers());

function setup() {
  vi.useFakeTimers();
  let leave: () => void = () => undefined;
  const end = { apply: vi.fn(), drop: vi.fn() };
  const win = openMergeWindow(5, end, (fn) => {
    leave = fn;
    return () => undefined;
  });
  return { ...end, win, leave: () => leave() };
}

describe('the Undo window of "Keep both changes"', () => {
  it('applies once when it ends', () => {
    const s = setup();
    vi.advanceTimersByTime(4999);
    expect(s.apply).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(s.apply).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(s.apply).toHaveBeenCalledTimes(1);
    expect(s.drop).not.toHaveBeenCalled();
  });

  it('never applies after Undo', () => {
    const s = setup();
    expect(s.win.cancel()).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(s.apply).not.toHaveBeenCalled();
    expect(s.drop).not.toHaveBeenCalled();
    expect(s.win.cancel()).toBe(false);
  });

  it('cannot be undone once applied', () => {
    const s = setup();
    vi.advanceTimersByTime(5000);
    expect(s.win.cancel()).toBe(false);
  });

  it('is dropped, not applied, when the page goes away inside it', () => {
    const s = setup();
    s.leave();
    vi.advanceTimersByTime(10_000);
    expect(s.apply).not.toHaveBeenCalled();
    expect(s.drop).toHaveBeenCalledTimes(1);
    expect(s.win.cancel()).toBe(false);
  });
});
