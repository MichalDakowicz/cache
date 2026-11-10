import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  confirmPassword,
  deviceKeyOf,
  getClient,
  isSecretsSetUp,
  sessionFromKey,
  setupSecrets,
  SecretsError,
  unlockSecrets,
  type ConfirmResult,
  type Policy,
  type SecretSession,
} from '@cache/core';
import { clearCopiedSecret } from '../../lib/clipboard';
import { verifyBiometric, hasBiometricCredential } from './biometric';
import { forgetDeviceKey, loadDeviceKey, saveDeviceKey, useKeptKey } from './deviceKey';
import { currentPolicy, syncAfterAuth, useDeviceState } from './deviceStore';
import { lockState, onLeaveOpen } from './lockStore';
import { rememberPassword } from './passwordAt';
import {
  closeSecretsSession,
  secretsSession,
  setSecretsSession,
  useSecretsSession,
} from './secretsSession';

export { CLEAR_COPIED_MS } from '../../lib/clipboard';

/** The prototype's vault board: secrets lock again after 5 minutes. */
export const SECRETS_OPEN_MS = 5 * 60_000;

let openUntil = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Whether a key kept on this device has been looked for since secrets last locked. */
let probe: 'idle' | 'running' | 'done' = 'idle';
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((l) => l());
}

function openSecrets(session: SecretSession): void {
  setSecretsSession(session);
  clearTimeout(timer);
  if (currentPolicy().secrets === 'none') {
    openUntil = 0;
  } else {
    openUntil = Date.now() + SECRETS_OPEN_MS;
    timer = setTimeout(lockSecrets, SECRETS_OPEN_MS);
  }
  emit();
}

export function lockSecrets(): void {
  openUntil = 0;
  probe = 'idle';
  clearTimeout(timer);
  closeSecretsSession();
  void clearCopiedSecret();
  emit();
}

// secrets never stay unlocked once the app locks or the session drops
onLeaveOpen(() => {
  lockSecrets();
  // a session that ended is no reason to keep a key on this device
  if (lockState().phase === 'signed-out') void forgetDeviceKey();
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

const keepsKey = (policy: Policy): boolean => policy === 'none' || policy === 'biometric';

/** Creates the vault the first time (the owner's choice on this board), else unwraps it. */
async function sessionForPassword(password: string): Promise<SecretSession> {
  if (!(await isSecretsSetUp())) {
    try {
      return await setupSecrets(password);
    } catch (err) {
      // another tab set it up first
      if (!(err instanceof SecretsError && err.code === 'already-setup')) throw err;
    }
  }
  return unlockSecrets(password);
}

async function passwordUnlock(password: string): Promise<ConfirmResult> {
  const result = await confirmPassword(getClient(), password);
  if (result !== 'ok') return result;
  let session: SecretSession;
  try {
    session = await sessionForPassword(password);
  } catch (err) {
    if (!(err instanceof SecretsError)) throw err;
    // sign-in accepted the password, so a failed unwrap is a broken vault rather than a typo
    return err.code === 'request-failed' ? 'unreachable' : 'wrong-password';
  }
  rememberPassword(Date.now());
  await syncAfterAuth();
  if (keepsKey(currentPolicy().secrets)) await saveDeviceKey(deviceKeyOf(session));
  openSecrets(session);
  return 'ok';
}

async function openFromDevice(): Promise<boolean> {
  const key = await loadDeviceKey();
  if (!key) return false;
  try {
    openSecrets(sessionFromKey(key));
  } catch {
    await forgetDeviceKey();
    return false;
  }
  return true;
}

export interface SecretsGate {
  /** What this device asks for before showing passwords and env values. */
  policy: Policy;
  /** The method to offer: biometrics fall back to the password when not enrolled or no key is kept. */
  method: 'none' | 'password' | 'biometric';
  /** Secrets may be shown now. */
  open: boolean;
  /** Still looking for a key kept on this device; nothing to ask yet. */
  restoring: boolean;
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
  const looked = useSyncExternalStore(subscribe, () => probe);
  const session = useSecretsSession();
  const kept = useKeptKey();
  const policy = devicePolicy.secrets;
  const enrolled = biometric || hasBiometricCredential();
  const method = policy === 'biometric' && !(enrolled && kept === 'yes') ? 'password' : policy;

  useEffect(() => {
    if (policy === 'password' || probe !== 'idle' || secretsSession()) return;
    probe = 'running';
    // 'nothing' opens silently from the kept key; biometrics only need to know whether one exists
    const look = policy === 'none' ? openFromDevice() : loadDeviceKey();
    void look.finally(() => {
      probe = 'done';
      emit();
    });
  }, [policy, looked]);

  const unlockWithPassword = useCallback(passwordUnlock, []);

  const unlockWithBiometric = useCallback(async () => {
    if (!(await verifyBiometric())) return false;
    return openFromDevice();
  }, []);

  const open = session !== null && (policy === 'none' || until > Date.now());
  return {
    policy,
    method,
    open,
    restoring: !open && policy !== 'password' && looked !== 'done',
    openUntil: policy === 'none' ? 0 : until,
    unlockWithPassword,
    unlockWithBiometric,
    lock: lockSecrets,
  };
}

/** When the open window ends, for the corner timer; 0 when locked or not time-limited. Does not look for kept keys. */
export function useSecretsTimer(): number {
  const until = useSyncExternalStore(subscribe, () => openUntil);
  const session = useSecretsSession();
  return session && currentPolicy().secrets !== 'none' && until > Date.now() ? until : 0;
}
