import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  confirmPassword,
  deviceKeyOf,
  getClient,
  isSecretsSetUp,
  localPolicy,
  sessionFromKey,
  setupSecrets,
  SecretsError,
  unlockSecrets,
  type Policy,
  type SecretSession,
} from '@cache/core';
import { verifyBiometric, hasBiometricCredential } from './biometric';
import { forgetDeviceKey, loadDeviceKey, saveDeviceKey, useKeptKey } from './deviceKey';
import { currentPolicy, syncAfterAuth, useDeviceState } from './deviceStore';
import { lockState, onLeaveOpen, onSignedOut, useLockState } from './lockStore';
import { rememberPassword } from './passwordAt';
import {
  enforceExpiry,
  lockSecrets,
  probeState,
  secretsGeneration,
  secretsOpenUntil,
  secretsSession,
  setProbeState,
  setSecretsSession,
  subscribeSecrets,
  useSecretsSession,
} from './secretsSession';
import {
  mayKeepKey,
  probeStillValid,
  shouldProbe,
  unlockFailure,
  type UnlockResult,
} from './secretsRules';

export { CLEAR_COPIED_MS } from '../../lib/clipboard';
export { lockSecrets };

/** The prototype's vault board: secrets lock again after 5 minutes. */
export const SECRETS_OPEN_MS = 5 * 60_000;

function openSecrets(session: SecretSession): void {
  setSecretsSession(session, currentPolicy().secrets === 'none' ? 0 : SECRETS_OPEN_MS);
}

// secrets never stay unlocked once the app locks or the session drops
onLeaveOpen(() => lockSecrets());
onSignedOut(() => {
  lockSecrets();
  // a session that ended is no reason to keep a key on this device
  void forgetDeviceKey();
});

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

/** Written only while this device's policy, live and saved, still keeps a key. */
async function keepKey(session: SecretSession): Promise<void> {
  const allowed = () => mayKeepKey(currentPolicy().secrets, localPolicy(localStorage).secrets);
  if (!allowed()) return;
  await saveDeviceKey(deviceKeyOf(session));
  // the policy may have moved to 'password' while the write was in flight
  if (!allowed()) await forgetDeviceKey();
}

async function passwordUnlock(password: string): Promise<UnlockResult> {
  const result = await confirmPassword(getClient(), password);
  if (result !== 'ok') return result;
  let session: SecretSession;
  try {
    session = await sessionForPassword(password);
  } catch (err) {
    const failure = err instanceof SecretsError ? unlockFailure(err.code) : null;
    if (!failure) throw err;
    return failure;
  }
  rememberPassword(Date.now());
  await syncAfterAuth();
  await keepKey(session);
  openSecrets(session);
  return 'ok';
}

/** isCurrent is asked after the key is read, so a stale probe never opens anything. */
async function openFromDevice(isCurrent: () => boolean = () => true): Promise<boolean> {
  const key = await loadDeviceKey();
  if (!key || !isCurrent()) return false;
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
  unlockWithPassword: (password: string) => Promise<UnlockResult>;
  unlockWithBiometric: () => Promise<boolean>;
  lock: () => void;
}

/** For the Vault and Envs screens: whether secrets may be shown, and how to ask for them. */
export function useSecretsGate(): SecretsGate {
  const { policy: devicePolicy, biometric } = useDeviceState();
  const { phase } = useLockState();
  const until = useSyncExternalStore(subscribeSecrets, secretsOpenUntil);
  const looked = useSyncExternalStore(subscribeSecrets, probeState);
  const session = useSecretsSession();
  const kept = useKeptKey();
  const policy = devicePolicy.secrets;
  const enrolled = biometric || hasBiometricCredential();
  const method = policy === 'biometric' && !(enrolled && kept === 'yes') ? 'password' : policy;

  useEffect(() => {
    enforceExpiry();
    if (!shouldProbe({ phase, policy, probe: probeState(), hasSession: !!secretsSession() }))
      return;
    const generation = secretsGeneration();
    const isCurrent = () =>
      probeStillValid({
        startedGeneration: generation,
        generation: secretsGeneration(),
        startedPolicy: policy,
        policy: currentPolicy().secrets,
        phase: lockState().phase,
      });
    setProbeState('running');
    // 'nothing' opens silently from the kept key; biometrics only need to know whether one exists
    const look = policy === 'none' ? openFromDevice(isCurrent) : loadDeviceKey();
    void look.finally(() => {
      // a lock in the meantime already reset the probe for whoever looks next
      if (generation === secretsGeneration()) setProbeState(isCurrent() ? 'done' : 'idle');
    });
  }, [policy, looked, phase]);

  const unlockWithPassword = useCallback(passwordUnlock, []);

  const unlockWithBiometric = useCallback(async () => {
    if (!(await verifyBiometric())) return false;
    return openFromDevice();
  }, []);

  const open = session !== null;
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
  const until = useSyncExternalStore(subscribeSecrets, secretsOpenUntil);
  return currentPolicy().secrets !== 'none' ? until : 0;
}
