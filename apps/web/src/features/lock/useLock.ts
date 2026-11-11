import { useCallback, useEffect } from 'react';
import {
  localOpenDays,
  manualLockMethod,
  openGate,
  recordOpenDay,
  saveOpenDays,
  type ConfirmResult,
} from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import { verifyBiometric } from './biometric';
import { checkPasswordHere } from './confirmHere';
import { currentPolicy, startDeviceSession, sync, syncAfterAuth } from './deviceStore';
import { lockState, setLockState, useLockState } from './lockStore';
import { lastPasswordAt, rememberPassword } from './passwordAt';
import { lockSecrets } from './secretsStore';

const CHECK_MS = 60_000;

/** Decides whether Cache is locked now: on open, on the interval, and on `l` / the Lock button. */
function evaluate(): void {
  if (lockState().phase === 'signed-out') return;
  const now = Date.now();
  saveOpenDays(localStorage, recordOpenDay(localOpenDays(localStorage), now));
  const gate = openGate({
    policy: currentPolicy(),
    lastPasswordAt: lastPasswordAt(),
    openDays: localOpenDays(localStorage),
    now,
  });
  const phase = lockState().phase;
  if (!gate.locked) return phase === 'checking' ? setLockState({ phase: 'open' }) : undefined;
  // after startup only the password coming due locks, or deepens a lock; the open policy is for startup
  if (phase !== 'checking' && !gate.reask) return;
  setLockState({ phase: 'locked', method: gate.method, reask: gate.reask });
}

export function useLock() {
  const state = useLockState();

  useEffect(() => {
    const stop = startDeviceSession();
    evaluate();
    const timer = setInterval(evaluate, CHECK_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') evaluate();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stop();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useAppEvent('lock', () => {
    if (lockState().phase !== 'open') return;
    lockSecrets();
    setLockState({ phase: 'locked', method: manualLockMethod(currentPolicy()), reask: false });
  });

  const unlockWithPassword = useCallback(async (password: string): Promise<ConfirmResult> => {
    const { result, local } = await checkPasswordHere(password);
    if (result === 'ok') {
      rememberPassword(Date.now());
      // a check made on the device alone does not tell the server accepted this session
      await (local ? sync() : syncAfterAuth());
      setLockState({ phase: 'open' });
    }
    return result;
  }, []);

  const unlockWithBiometric = useCallback(async (): Promise<boolean> => {
    const ok = await verifyBiometric();
    if (ok) setLockState({ phase: 'open' });
    return ok;
  }, []);

  return { state, unlockWithPassword, unlockWithBiometric };
}
