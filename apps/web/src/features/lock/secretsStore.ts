import { useCallback, useSyncExternalStore } from 'react';
import { confirmPassword, getClient, type ConfirmResult, type Policy } from '@cache/core';
import { verifyBiometric, hasBiometricCredential } from './biometric';
import { syncAfterAuth, useDeviceState } from './deviceStore';
import { onLeaveOpen } from './lockStore';
import { rememberPassword } from './passwordAt';

/** The prototype's vault board: secrets lock again after 5 minutes. */
export const SECRETS_OPEN_MS = 5 * 60_000;

let openUntil = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((l) => l());
}

function openSecrets(): void {
  openUntil = Date.now() + SECRETS_OPEN_MS;
  clearTimeout(timer);
  timer = setTimeout(lockSecrets, SECRETS_OPEN_MS);
  emit();
}

export function lockSecrets(): void {
  openUntil = 0;
  clearTimeout(timer);
  emit();
}

// secrets never stay unlocked once the app locks or the session drops
onLeaveOpen(lockSecrets);

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export interface SecretsGate {
  /** What this device asks for before showing passwords and env values. */
  policy: Policy;
  /** The method to offer: biometrics fall back to the password when not enrolled here. */
  method: 'none' | 'password' | 'biometric';
  /** Secrets may be shown now. */
  open: boolean;
  /** When the open window ends, in ms since epoch; 0 when locked or not time-limited. */
  openUntil: number;
  unlockWithPassword: (password: string) => Promise<ConfirmResult>;
  unlockWithBiometric: () => Promise<boolean>;
  lock: () => void;
}

/** For the Vault and Envs screens: whether secrets may be shown, and how to ask for them. */
export function useSecretsGate(): SecretsGate {
  const { policy: devicePolicy, biometric } = useDeviceState();
  const until = useSyncExternalStore(subscribe, () => openUntil);
  const policy = devicePolicy.secrets;
  const method =
    policy === 'biometric' && !(biometric || hasBiometricCredential()) ? 'password' : policy;

  const unlockWithPassword = useCallback(async (password: string) => {
    const result = await confirmPassword(getClient(), password);
    if (result === 'ok') {
      rememberPassword(Date.now());
      await syncAfterAuth();
      openSecrets();
    }
    return result;
  }, []);

  const unlockWithBiometric = useCallback(async () => {
    const ok = await verifyBiometric();
    if (ok) openSecrets();
    return ok;
  }, []);

  return {
    policy,
    method,
    open: policy === 'none' || until > Date.now(),
    openUntil: policy === 'none' ? 0 : until,
    unlockWithPassword,
    unlockWithBiometric,
    lock: lockSecrets,
  };
}
