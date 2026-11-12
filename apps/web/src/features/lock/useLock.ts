import { useCallback, useEffect } from 'react';
import { localOpenDays, recordOpenDay, saveOpenDays, type ConfirmResult } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import { verifyBiometric } from './biometric';
import { checkPasswordHere } from './confirmHere';
import { startDeviceSession, sync, syncAfterAuth } from './deviceStore';
import { lockState, setLockState, useLockState } from './lockStore';
import { savedAppLock } from './appLocked';
import { currentGate } from './currentGate';
import { rememberPassword } from './passwordAt';
import { takeOpenOnce } from './tabAlive';
import { appUnlocked, lockApp, openAfterUnlock } from './lockApp';
import { useIdleLock } from './useIdleLock';

const CHECK_MS = 60_000;

/** Decides whether Cache is locked now: on open, on the interval, and on `l` / the Lock button. */
function evaluate(): void {
  if (lockState().phase === 'signed-out') return;
  const now = Date.now();
  saveOpenDays(localStorage, recordOpenDay(localOpenDays(localStorage), now));
  const gate = currentGate(now);
  const phase = lockState().phase;
  // a sign-in that reloaded the page already asked for the password
  if (phase === 'checking' && takeOpenOnce(sessionStorage)) return setLockState({ phase: 'open' });
  // a lock from before this start (Lock now, or idle) survives the reload and new tabs
  const kept = phase === 'checking' ? savedAppLock(localStorage) : null;
  if (kept) {
    const reask = gate.locked && gate.reask;
    return setLockState({
      phase: 'locked',
      method: reask ? 'password' : kept.method,
      reask,
      ...(kept.idle && !reask ? { idle: kept.idle } : {}),
    });
  }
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

  useIdleLock();
  useAppEvent('lock', () => lockApp());

  const unlockWithPassword = useCallback(async (password: string): Promise<ConfirmResult> => {
    const { result, local } = await checkPasswordHere(password);
    if (result === 'ok') {
      rememberPassword(Date.now());
      // a check made on the device alone does not tell the server accepted this session
      await (local ? sync() : syncAfterAuth());
      if (openAfterUnlock()) appUnlocked();
    }
    return result;
  }, []);

  const unlockWithBiometric = useCallback(async (): Promise<boolean> => {
    const ok = await verifyBiometric();
    // a fingerprint does not settle a password that came due while this was locked
    if (ok && openAfterUnlock()) appUnlocked();
    return ok;
  }, []);

  return { state, unlockWithPassword, unlockWithBiometric };
}
