import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmbedScheduler } from '../src/ai/indexing/embedScheduler';

afterEach(() => vi.useRealTimers());

describe('embed scheduler', () => {
  it('runs once per row after the delay, restarting it on every save', () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const s = createEmbedScheduler(run, 10_000);
    s.push('notes', 'n1');
    vi.advanceTimersByTime(6000);
    s.push('notes', 'n1');
    vi.advanceTimersByTime(6000);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(4000);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith('notes', 'n1');
  });

  it('keeps rows apart, even a note and a doc with the same id', () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const s = createEmbedScheduler(run, 1000);
    s.push('notes', 'x');
    s.push('docs', 'x');
    vi.advanceTimersByTime(1000);
    expect(run.mock.calls).toEqual([
      ['notes', 'x'],
      ['docs', 'x'],
    ]);
  });

  it('cancels everything that is waiting', () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const s = createEmbedScheduler(run, 1000);
    s.push('notes', 'n1');
    s.cancel();
    vi.advanceTimersByTime(5000);
    expect(run).not.toHaveBeenCalled();
  });
});
