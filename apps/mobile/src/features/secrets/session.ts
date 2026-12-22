import { useSyncExternalStore } from 'react';
import { isExpired, type ProbeState, type SecretSession } from '@cache/core';
import { secretClip } from '../../../modules/secret-guard';
import { onAppState } from '../../native/appState';

/** The open secrets of this run. Memory only: a new process starts locked. */
let current: SecretSession | null = null;
/** When the window ends, by the wall clock; 0 when nothing is open or there is no limit. */
let openUntil = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let generation = 0;
let probe: ProbeState = 'idle';
const listeners = new Set<() => void>();

const emit = (): void => listeners.forEach((l) => l());

export const subscribeSecretsState = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** An expired session counts as locked even if its timer never got to run. */
export const secretsSession = (): SecretSession | null =>
  current && !current.locked && !isExpired(openUntil, Date.now()) ? current : null;

export const secretsOpenUntil = (): number => (current && !current.locked ? openUntil : 0);

/** Bumped on every lock, so work that started earlier can tell it is stale. */
export const secretsGeneration = (): number => generation;
export const probeState = (): ProbeState => probe;

export function setProbeState(next: ProbeState): void {
  if (next === probe) return;
  probe = next;
  emit();
}

/** A windowMs of 0 keeps the session open until something locks it. */
export function setSecretsSession(session: SecretSession, windowMs: number): void {
  current?.lock();
  clearTimeout(timer);
  current = session;
  openUntil = windowMs > 0 ? Date.now() + windowMs : 0;
  if (windowMs > 0) timer = setTimeout(lockSecrets, windowMs);
  emit();
}

/** Locks, and takes a copied secret off the clipboard. */
export function lockSecrets(): void {
  generation += 1;
  openUntil = 0;
  probe = 'idle';
  clearTimeout(timer);
  current?.lock();
  current = null;
  void secretClip.clearNow().catch(() => {});
  emit();
}

/** Timers stop while the process is frozen or the phone sleeps; this check does not. */
export function enforceExpiry(): void {
  if (current && isExpired(openUntil, Date.now())) lockSecrets();
}

// subscribed at import, ahead of the screens: they never come back over an expired session
onAppState(enforceExpiry);

export const useSecretsSession = (): SecretSession | null =>
  useSyncExternalStore(subscribeSecretsState, secretsSession);
export const useSecretsOpenUntil = (): number =>
  useSyncExternalStore(subscribeSecretsState, secretsOpenUntil);
export const useProbeState = (): ProbeState =>
  useSyncExternalStore(subscribeSecretsState, probeState);
