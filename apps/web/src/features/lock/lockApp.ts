import { manualLockMethod } from '@cache/core';
import { broadcastAppLock, onAppLockMessage } from './appLockChannel';
import { clearAppLocked, saveAppLocked } from './appLocked';
import { recordActivity } from './activity';
import { passwordDue } from './currentGate';
import { currentPolicy } from './deviceStore';
import { lockState, setLockState } from './lockStore';
import { lockSecrets } from './secretsSession';

/**
 * Locks the app in every tab of this browser, the way Lock now does. An idle lock names the
 * setting it came from, so the lock screen can say so. The lock is kept, so a reload or a new tab
 * cannot open past it.
 */
export function lockApp(idleMinutes?: number): void {
  if (lockState().phase !== 'open') return;
  const method = manualLockMethod(currentPolicy());
  const idle = idleMinutes ? { idle: idleMinutes } : {};
  lockSecrets();
  saveAppLocked(localStorage, { method, ...idle });
  setLockState({ phase: 'locked', method, reask: false, ...idle });
  broadcastAppLock({ kind: 'lock', ...idle });
}

/** This tab opened the app again; the others follow, and the clock of being away starts over. */
export function appUnlocked(): void {
  clearAppLocked(localStorage);
  recordActivity(localStorage, Date.now(), true);
  broadcastAppLock({ kind: 'unlock' });
}

/**
 * Opens this tab after an unlock, unless the password has come due meanwhile: then the lock
 * deepens to a password re-ask. Returns whether it opened.
 */
export function openAfterUnlock(): boolean {
  if (passwordDue()) {
    setLockState({ phase: 'locked', method: 'password', reask: true });
    return false;
  }
  setLockState({ phase: 'open' });
  return true;
}

/** Follows a lock or unlock from another tab; nothing is sent back. */
export function followOtherTabs(): () => void {
  return onAppLockMessage((message) => {
    const { phase } = lockState();
    if (message.kind === 'lock') {
      if (phase !== 'open') return;
      lockSecrets(false);
      setLockState({
        phase: 'locked',
        method: manualLockMethod(currentPolicy()),
        reask: false,
        ...(message.idle ? { idle: message.idle } : {}),
      });
    } else if (phase === 'locked') openAfterUnlock();
  });
}
