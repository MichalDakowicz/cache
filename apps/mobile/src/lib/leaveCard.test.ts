import { describe, expect, it, vi } from 'vitest';
import { leaveCard } from './leaveCard';

function app(foreground = true) {
  let listener: ((active: boolean) => void) | null = null;
  return {
    isForeground: () => foreground,
    onAppState: (fn: (active: boolean) => void) => {
      listener = fn;
      return () => void (listener = null);
    },
    change: (active: boolean) => listener?.(active),
  };
}

describe('leaving the share card', () => {
  it('runs once when Home stops the animation before its end', () => {
    const a = app();
    const then = vi.fn();
    let end!: () => void;
    leaveCard((e) => (end = e), then, a);
    expect(then).not.toHaveBeenCalled();
    a.change(false);
    end();
    a.change(false);
    expect(then).toHaveBeenCalledTimes(1);
  });

  it('runs at once when the app already left', () => {
    const then = vi.fn();
    const animate = vi.fn();
    leaveCard(animate, then, app(false));
    expect(then).toHaveBeenCalledTimes(1);
    expect(animate).not.toHaveBeenCalled();
  });
});
