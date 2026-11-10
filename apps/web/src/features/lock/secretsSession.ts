import { useSyncExternalStore } from 'react';
import type { SecretSession } from '@cache/core';

let current: SecretSession | null = null;
const listeners = new Set<() => void>();

const emit = (): void => listeners.forEach((l) => l());

export const secretsSession = (): SecretSession | null =>
  current && !current.locked ? current : null;

export function setSecretsSession(session: SecretSession): void {
  current?.lock();
  current = session;
  emit();
}

/** Locks the key and drops the handle. */
export function closeSecretsSession(): void {
  if (!current) return;
  current.lock();
  current = null;
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The unlocked session for the Vault and Envs screens; null while secrets are closed. */
export function useSecretsSession(): SecretSession | null {
  return useSyncExternalStore(subscribe, secretsSession);
}
