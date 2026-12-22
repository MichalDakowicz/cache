import { useSyncExternalStore } from 'react';
import { type SecretSession, isExpired, type ProbeState } from '@cache/core';
import { clearCopiedSecret } from '../../lib/clipboard';
import {
  closeOwnedMenu,
  ENV_MENU,
  TRASHED_ENV_MENU,
  TRASHED_LOGIN_MENU,
  VAULT_MENU,
} from '../../ui/menuStore';
import { dropEnvHeld } from '../envs/envUndoStore';
import { dropVaultPop } from '../vault/vaultPopStore';
import { broadcastLock, onRemoteLock } from './secretsChannel';

let current: SecretSession | null = null;
let openUntil = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let generation = 0;
/** The length of the current window; 0 when it is not limited. */
let windowLength = 0;
let extendedAt = 0;
/** Typing extends the window at most this often. */
const EXTEND_EVERY_MS = 10_000;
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
  windowLength = windowMs > 0 ? windowMs : 0;
  extendedAt = Date.now();
  openUntil = windowMs > 0 ? extendedAt + windowMs : 0;
  // this tab's own expiry says nothing about another tab's newer window
  if (windowMs > 0) timer = setTimeout(() => lockSecrets(false), windowMs);
  emit();
}

/**
 * Activity inside an open, time-limited window pushes its end out by a full window again, so
 * it never runs out mid-edit. Never opens anything, never limits a session that has no limit.
 */
export function extendSecrets(): void {
  const now = Date.now();
  if (!secretsSession() || windowLength === 0 || now - extendedAt < EXTEND_EVERY_MS) return;
  extendedAt = now;
  openUntil = now + windowLength;
  clearTimeout(timer);
  timer = setTimeout(() => lockSecrets(false), windowLength);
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
  windowLength = 0;
  [VAULT_MENU, ENV_MENU, TRASHED_LOGIN_MENU, TRASHED_ENV_MENU].forEach(closeOwnedMenu);
  // a deleted key waiting for Undo holds its value; it goes with the lock
  dropEnvHeld();
  // a generator or history open on the vault goes at once, with the password it holds
  dropVaultPop();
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

/** This tab's own window running out: another tab may hold a newer one, so nobody is told. */
export const expireSecrets = (): void => lockSecrets(false);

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
