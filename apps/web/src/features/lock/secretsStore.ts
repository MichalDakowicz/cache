import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  deviceKeyOf,
  isSecretsSetUp,
  offlineLimitPassed,
  sessionFromKey,
  setupSecrets,
  SecretsError,
  unlockSecrets,
  type Policy,
  type SecretSession,
} from '@cache/core';
import { verifyBiometric, hasBiometricCredential } from './biometric';
import { checkPasswordHere } from './confirmHere';
import { forgetDeviceKey, loadDeviceKey, saveDeviceKey, useKeptKey } from './deviceKey';
import { currentPolicy, livePolicy, sync, syncAfterAuth, useDeviceState } from './deviceStore';
import { lockState, onLeaveOpen, onSignedOut, useLockState } from './lockStore';
import { rememberPassword } from './passwordAt';
import {
  enforceExpiry,
  expireSecrets,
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
  begin,
  bindLockLifecycle,
  finishUnlock,
  keepKey,
  keyWithinLimit,
  openFromDevice,
  probeKey,
  type FlowEnv,
} from './secretsFlow';
import { shouldProbe, unlockFailure, type ProbeState, type UnlockResult } from './secretsRules';

export { expireSecrets, lockSecrets };

/** The window length is read at unlock: a new setting applies from the next one. */
function openSecrets(session: SecretSession): void {
  const policy = currentPolicy();
  setSecretsSession(session, policy.secrets === 'none' ? 0 : policy.secretsOpenMinutes * 60_000);
}

const env: FlowEnv = {
  generation: secretsGeneration,
  policy: () => currentPolicy().secrets,
  phase: () => lockState().phase,
  loadKey: () =>
    keyWithinLimit({
      limitPassed: () =>
        offlineLimitPassed(localStorage, Date.now(), currentPolicy().offlineLimitDays),
      settle: sync,
      load: loadDeviceKey,
    }),
  forgetKey: forgetDeviceKey,
  sessionFromKey,
  open: openSecrets,
};

bindLockLifecycle({ onLeaveOpen, onSignedOut, lock: lockSecrets, forgetKey: forgetDeviceKey });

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

const keepFor = (session: SecretSession) =>
  keepKey({
    live: () => livePolicy().secrets,
    saved: () => currentPolicy().secrets,
    save: () => saveDeviceKey(deviceKeyOf(session)),
    forget: forgetDeviceKey,
  });

async function passwordUnlock(password: string): Promise<UnlockResult> {
  // what the app looked like when the password was typed: a lock or policy change during the
  // checks below must not be answered by opening secrets
  const started = begin(env);
  const { result, local } = await checkPasswordHere(password);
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
  await (local ? sync() : syncAfterAuth());
  await finishUnlock(env, started, session, keepFor);
  return 'ok';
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

/**
 * Looks for a key kept on this device, once per lock, while `enabled`: the vault and envs
 * screens always do, the Trash only so its logins can show without a detour through the vault.
 */
function useKeyProbe(enabled: boolean, policy: Policy, phase: string, looked: ProbeState): void {
  useEffect(() => {
    if (!enabled) return;
    enforceExpiry();
    if (!shouldProbe({ phase, policy, probe: probeState(), hasSession: !!secretsSession() }))
      return;
    // another tab changed the policy and this tab has not caught up yet: wait for it
    if (currentPolicy().secrets !== policy) return;
    const started = begin(env);
    setProbeState('running');
    // 'nothing' opens silently from the kept key; biometrics only need to know whether one exists
    void probeKey(env, started, policy === 'none')
      .catch(() => false)
      .then((current) => {
        // a lock in the meantime already reset the probe for whoever looks next
        if (started.generation === secretsGeneration()) setProbeState(current ? 'done' : 'idle');
      });
  }, [enabled, policy, looked, phase]);
}

/** The Trash asks for the same look at the kept key, but only while it is the view on screen. */
export function useSecretsProbe(enabled: boolean): void {
  const { policy } = useDeviceState();
  const { phase } = useLockState();
  const looked = useSyncExternalStore(subscribeSecrets, probeState);
  useKeyProbe(enabled, policy.secrets, phase, looked);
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
  const limited = offlineLimitPassed(localStorage, Date.now(), devicePolicy.offlineLimitDays);
  const method =
    policy === 'biometric' && !(enrolled && kept === 'yes' && !limited) ? 'password' : policy;

  useKeyProbe(true, policy, phase, looked);

  const unlockWithPassword = useCallback(passwordUnlock, []);

  const unlockWithBiometric = useCallback(async () => {
    const started = begin(env);
    if (!(await verifyBiometric())) return false;
    return openFromDevice(env, started);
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
