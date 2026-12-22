import { useEffect } from 'react';
import { secretsFlow, shouldProbe, type Policy, type UnlockResult } from '@cache/core';
import { useStore } from '../../lib/store';
import { useForeground } from '../../native/appState';
import { deviceStore } from '../device/deviceState';
import { lockState, useIsOpen } from '../lock/lockStore';
import {
  enforceExpiry,
  lockSecrets,
  probeState,
  secretsGeneration,
  secretsSession,
  setProbeState,
  useProbeState,
  useSecretsSession,
} from './session';
import { env, secretsMethod, unlockFromDevice, unlockWithPassword } from './unlock';
import './forget';

export interface SecretsGate {
  policy: Policy;
  /** What to offer: the fingerprint falls back to the password when its key cannot be used. */
  method: 'none' | 'password' | 'biometric';
  open: boolean;
  /** Still opening from the key on this phone: nothing to ask yet. */
  restoring: boolean;
  /** The app is open and in front, so a prompt may be shown. */
  ready: boolean;
  unlockWithPassword: (password: string) => Promise<UnlockResult>;
  unlockWithBiometric: () => Promise<boolean>;
  lock: () => void;
}

/** 'Nothing' opens by itself from the kept key, once per lock. */
function openSilently(): void {
  enforceExpiry();
  const policy = env.policy();
  const phase = lockState().phase;
  const hasSession = !!secretsSession();
  if (policy !== 'none') return;
  if (!shouldProbe({ phase, policy, probe: probeState(), hasSession })) return;
  const started = secretsFlow.begin(env);
  setProbeState('running');
  void secretsFlow
    .probeKey(env, started, true)
    // a Keystore that fails counts as looked: asking again at once would only fail again
    .catch(() => true)
    .then((current) => {
      // a lock in the meantime already reset the probe for whoever looks next
      if (started.generation === secretsGeneration()) setProbeState(current ? 'done' : 'idle');
    });
}

/** For the Vault and Envs screens: whether secrets may be shown, and how to ask for them. */
export function useSecretsGate(): SecretsGate {
  const { policy: device } = useStore(deviceStore);
  const open = useSecretsSession() !== null;
  const probe = useProbeState();
  const appOpen = useIsOpen();
  const foreground = useForeground();
  const policy = device.secrets;

  useEffect(openSilently, [policy, probe, appOpen]);

  // asked only while locked: it reaches into the Keystore
  const method = open ? policy : secretsMethod();

  return {
    policy,
    method,
    open,
    restoring: !open && policy === 'none' && probe !== 'done',
    ready: appOpen && foreground,
    unlockWithPassword,
    unlockWithBiometric: unlockFromDevice,
    lock: lockSecrets,
  };
}
