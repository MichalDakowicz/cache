import { afterEach, describe, expect, it, vi } from 'vitest';
import { onEnterOpen, onLeaveOpen, onSignedOut, setLockState, type LockState } from './lockStore';

const stops: Array<() => void> = [];
afterEach(() => {
  stops.splice(0).forEach((s) => s());
  setLockState({ phase: 'checking' });
});

const locked: LockState = { phase: 'locked', method: 'password', reask: false };

describe('signed-out hook', () => {
  it.each([
    ['checking', { phase: 'checking' }],
    ['open', { phase: 'open' }],
    ['locked', locked],
  ] as Array<[string, LockState]>)('runs when entering from %s', (_name, from) => {
    const hook = vi.fn();
    stops.push(onSignedOut(hook));
    setLockState(from);
    setLockState({ phase: 'signed-out' });
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it('does not run again while already signed out, nor for other phases', () => {
    const hook = vi.fn();
    stops.push(onSignedOut(hook));
    setLockState({ phase: 'open' });
    setLockState(locked);
    expect(hook).not.toHaveBeenCalled();
    setLockState({ phase: 'signed-out' });
    setLockState({ phase: 'signed-out' });
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it('leaving open still fires its own hook', () => {
    const leave = vi.fn();
    stops.push(onLeaveOpen(leave));
    setLockState({ phase: 'open' });
    setLockState({ phase: 'signed-out' });
    expect(leave).toHaveBeenCalledTimes(1);
  });
});

describe('enter-open hook', () => {
  it('runs on every move into open, not while staying open', () => {
    const hook = vi.fn();
    stops.push(onEnterOpen(hook));
    setLockState({ phase: 'open' });
    setLockState({ phase: 'open' });
    expect(hook).toHaveBeenCalledTimes(1);
    setLockState(locked);
    setLockState({ phase: 'open' });
    expect(hook).toHaveBeenCalledTimes(2);
  });

  it('stops after unsubscribing', () => {
    const hook = vi.fn();
    onEnterOpen(hook)();
    setLockState({ phase: 'open' });
    expect(hook).not.toHaveBeenCalled();
  });
});
