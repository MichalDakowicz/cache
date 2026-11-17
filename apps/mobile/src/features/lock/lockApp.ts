import { manualLockMethod, saveAppLocked, savePasswordAt } from '@cache/core';
import { keyValue } from '../../native/storage';
import { currentPolicy } from '../device/deviceState';
import { recordActivity } from './activity';
import { lockState, passwordDue, setLockState } from './lockStore';

/**
 * Locks the app. An idle lock names the setting it came from, so the lock screen can say so. The
 * lock is kept, so closing and reopening the app cannot open past it.
 */
export function lockApp(idleMinutes?: number): void {
  if (lockState().phase !== 'open') return;
  const method = manualLockMethod(currentPolicy());
  const idle = idleMinutes ? { idle: idleMinutes } : {};
  saveAppLocked(keyValue, { method, ...idle });
  setLockState({ phase: 'locked', method, reask: false, ...idle });
}

/**
 * Opens after an unlock, unless the password has come due meanwhile: then the lock deepens to a
 * password re-ask. Returns whether it opened.
 */
export function openAfterUnlock(): boolean {
  if (passwordDue()) {
    setLockState({ phase: 'locked', method: 'password', reask: true });
    return false;
  }
  setLockState({ phase: 'open' });
  recordActivity(Date.now());
  return true;
}

/** A sign-in is a password typed here: it seeds the record and opens, so it never locks at once. */
export function passwordTyped(now: number): void {
  savePasswordAt(keyValue, now);
  recordActivity(now);
  setLockState({ phase: 'open' });
}
