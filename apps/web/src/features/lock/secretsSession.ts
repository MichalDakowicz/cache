import { useSyncExternalStore } from 'react';
import type { SecretSession } from '@cache/core';
import { clearCopiedSecret } from '../../lib/clipboard';
import { broadcastLock, onRemoteLock } from './secretsChannel';
import { isExpired, type ProbeState } from './secretsRules';

let current: SecretSession | null = null;
let openUntil = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let generation = 0;
/** Whether a key kept on this device has been looked for since secrets last locked. */
let probe: ProbeState = 'idle';
const listeners = new Set<() => void>();

const emit = (): void => listeners.forEach((l) => l());

/** The open session; an expired one counts as locked even if its timer never got to run. */
export const secretsSession = (): SecretSession | null =>
  current && !current.locked && !isExpired(openUntil, Date.now()) ? current : null;

/** When the window ends (ms since epoch); 0 when nothing is open or the session is not limited. */
export const secretsOpenUntil = (): number => (current && !current.locked ? openUntil : 0);

/** Bumped on every lock, so work that started earlier can tell it is stale. */
export const secretsGeneration = (): number => generation;
export const probeState = (): ProbeState => probe;

export function setProbeState(next: ProbeState): void {
  if (next === probe) return;
  probe = next;
  emit();
}

/** windowMs of 0 keeps the session open until something locks it. */
export function setSecretsSession(session: SecretSession, windowMs: number): void {
  current?.lock();
  clearTimeout(timer);
  current = session;
  openUntil = windowMs > 0 ? Date.now() + windowMs : 0;
  // this tab's own expiry says nothing about another tab's newer window
  if (windowMs > 0) timer = setTimeout(() => lockSecrets(false), windowMs);
  emit();
}

let announced = false;

/**
 * Locks everything here and wipes a copied secret. `broadcast` is for locks the user asked for
 * (lock button, app lock, sign-out, a policy change made here); this tab's own expiry and locks
 * that came from elsewhere pass false. Locks in the same tick tell the other tabs once.
 */
export function lockSecrets(broadcast = true): void {
  generation += 1;
  openUntil = 0;
  probe = 'idle';
  clearTimeout(timer);
  current?.lock();
  current = null;
  void clearCopiedSecret();
  if (broadcast && !announced) {
    announced = true;
    broadcastLock();
    queueMicrotask(() => {
      announced = false;
    });
  }
  emit();
}

/** Timers sleep with the machine; this is the check that does not. */
export function enforceExpiry(): void {
  if (current && isExpired(openUntil, Date.now())) lockSecrets(false);
}

onRemoteLock(() => lockSecrets(false));
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', enforceExpiry);
  window.addEventListener('focus', enforceExpiry);
}

export const subscribeSecrets = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The unlocked session for the Vault and Envs screens; null while secrets are closed. */
export function useSecretsSession(): SecretSession | null {
  return useSyncExternalStore(subscribeSecrets, secretsSession);
}
