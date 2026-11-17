import { describe, expect, it } from 'vitest';
import { decideLock } from './lockDecision';

const open = { locked: false } as const;
const asks = { locked: true, method: 'biometric', reask: false } as const;
const due = { locked: true, method: 'password', reask: true } as const;

describe('decideLock', () => {
  it('opens at start when nothing is asked for', () => {
    expect(decideLock({ phase: 'checking', gate: open, kept: null })).toEqual({ phase: 'open' });
  });

  it('locks at start by the open policy', () => {
    expect(decideLock({ phase: 'checking', gate: asks, kept: null })).toEqual({
      phase: 'locked',
      method: 'biometric',
      reask: false,
    });
  });

  it('keeps a lock from before the start, with its idle line', () => {
    expect(
      decideLock({ phase: 'checking', gate: open, kept: { method: 'password', idle: 15 } }),
    ).toEqual({ phase: 'locked', method: 'password', reask: false, idle: 15 });
  });

  it('deepens a kept lock when the password came due', () => {
    expect(
      decideLock({ phase: 'checking', gate: due, kept: { method: 'biometric', idle: 5 } }),
    ).toEqual({ phase: 'locked', method: 'password', reask: true });
  });

  it('after the start only a due password locks', () => {
    expect(decideLock({ phase: 'open', gate: asks, kept: null })).toBeNull();
    expect(decideLock({ phase: 'open', gate: open, kept: null })).toBeNull();
    expect(decideLock({ phase: 'open', gate: due, kept: null })).toEqual({
      phase: 'locked',
      method: 'password',
      reask: true,
    });
  });
});
