import { useEffect } from 'react';
import {
  confirmPasswordOrLocal,
  getClient,
  localOpenDays,
  recordOpenDay,
  saveOpenDays,
  savedAppLock,
  savePasswordAt,
  shouldLock,
  type ConfirmResult,
} from '@cache/core';
import { decideLock } from '../../lib/lockDecision';
import { onAppState } from '../../native/appState';
import { verifyBiometric } from '../../native/biometric';
import { isOnline } from '../../native/network';
import { keyValue } from '../../native/storage';
import { currentPolicy } from '../device/deviceState';
import { startDeviceSession, sync, syncAfterAuth } from '../device/deviceSession';
import { lastActivity, recordActivity } from './activity';
import { lockApp, openAfterUnlock } from './lockApp';
import { currentGate, lockState, setLockState, lockStore } from './lockStore';
import { useStore } from '../../lib/store';

const CHECK_MS = 60_000;
const IDLE_CHECK_MS = 10_000;

/** Decides whether Cache is locked now: on open, coming back to the front, and on the interval. */
function evaluate(): void {
  const now = Date.now();
  saveOpenDays(keyValue, recordOpenDay(localOpenDays(keyValue), now));
  const phase = lockState().phase;
  const kept = phase === 'checking' ? savedAppLock(keyValue) : null;
  const next = decideLock({ phase, gate: currentGate(now), kept });
  if (next) setLockState(next);
}

/** Away from the screen longer than "Lock after": the app was in the background, or closed. */
function lockIfAway(): void {
  if (lockState().phase !== 'open') return;
  const minutes = currentPolicy().lockAfterMinutes;
  if (shouldLock(Date.now(), lastActivity() ?? Date.now(), minutes)) lockApp(minutes);
}

/** What the share window runs as it opens: the same decision as the app's own start and return. */
export function checkLock(): void {
  evaluate();
  lockIfAway();
  if (lockState().phase === 'open') recordActivity(Date.now());
}

export async function unlockWithPassword(password: string): Promise<ConfirmResult> {
  const { result, local } = await confirmPasswordOrLocal(
    getClient(),
    password,
    keyValue,
    !isOnline(),
  );
  if (result === 'ok') {
    savePasswordAt(keyValue, Date.now());
    // a check made on the phone alone does not tell the server accepted this session
    await (local ? sync() : syncAfterAuth());
    openAfterUnlock();
  }
  return result;
}

let prompt: Promise<boolean> | null = null;

/** One prompt: the app's lock screen (behind) and the share window's may both ask. */
export function unlockWithBiometric(): Promise<boolean> {
  prompt ??= verifyBiometric()
    .then((ok) => {
      // a fingerprint does not settle a password that came due while this was locked
      if (ok) openAfterUnlock();
      return ok;
    })
    .finally(() => {
      prompt = null;
    });
  return prompt;
}

/** Starts the device session and keeps the lock decided: open, coming back to the front, each minute. */
export function useLock() {
  const { state } = useStore(lockStore);

  useEffect(() => {
    const stop = startDeviceSession();
    evaluate();
    lockIfAway();
    recordActivity(Date.now());
    const timer = setInterval(evaluate, CHECK_MS);
    // a phone left open on a stand locks too: the last touch is what counts
    const idleTimer = setInterval(lockIfAway, IDLE_CHECK_MS);
    const stopState = onAppState((active) => {
      if (active) {
        evaluate();
        lockIfAway();
        // a lock that just fell does not count the time away as time in front of the screen
        if (lockState().phase === 'open') recordActivity(Date.now());
      } else recordActivity(Date.now());
    });
    return () => {
      stop();
      clearInterval(timer);
      clearInterval(idleTimer);
      stopState();
    };
  }, []);

  return state;
}
