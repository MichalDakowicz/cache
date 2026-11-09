import { afterEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, toast, undoToast } from './toast';

afterEach(() => {
  dismissToast();
  vi.useRealTimers();
});

describe('undoToast', () => {
  it('runs the undo once and hides the toast', () => {
    const undo = vi.fn();
    toast('Archived', { undo });
    undoToast();
    undoToast();
    expect(undo).toHaveBeenCalledTimes(1);
  });
  it('hides itself after its seconds', () => {
    vi.useFakeTimers();
    const undo = vi.fn();
    toast('Archived', { seconds: 2, undo });
    vi.advanceTimersByTime(2100);
    undoToast();
    expect(undo).not.toHaveBeenCalled();
  });
});
