import type { OpenGate, SavedLock } from '@cache/core';

export type LockState =
  | { phase: 'checking' | 'open' }
  | { phase: 'locked'; method: 'password' | 'biometric'; reask: boolean; idle?: number };

/**
 * What the lock does when Cache starts, comes back to the front or the interval check runs; null
 * leaves it as it is. Same rules as the web: a lock kept from before the start survives it (a
 * password that came due deepens it), and after the start only a password that came due locks.
 */
export function decideLock(input: {
  phase: LockState['phase'];
  gate: OpenGate;
  kept: SavedLock | null;
}): LockState | null {
  const { phase, gate, kept } = input;
  const starting = phase === 'checking';
  if (starting && kept) {
    const reask = gate.locked && gate.reask;
    return {
      phase: 'locked',
      method: reask ? 'password' : kept.method,
      reask,
      ...(kept.idle && !reask ? { idle: kept.idle } : {}),
    };
  }
  if (!gate.locked) return starting ? { phase: 'open' } : null;
  if (!starting && !gate.reask) return null;
  return { phase: 'locked', method: gate.method, reask: gate.reask };
}
