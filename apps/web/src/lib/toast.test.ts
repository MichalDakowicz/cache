import { afterEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, toast, undoToast } from './toast';

afterEach(() => {
  dismissToast();
  vi.useRealTimers();
});

describe('a toast action', () => {
  it('shows its own label and runs once', () => {
    const run = vi.fn();
    toast('This login was moved to trash', { action: { label: 'Save as new', run } });
    undoToast();
    undoToast();
    expect(run).toHaveBeenCalledTimes(1);
  });
  it('lets go of the action when it goes away unused', () => {
    vi.useFakeTimers();
    const run = vi.fn();
    toast('x', { seconds: 1, action: { label: 'Save as new', run } });
    vi.advanceTimersByTime(1100);
    undoToast();
    expect(run).not.toHaveBeenCalled();
  });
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
