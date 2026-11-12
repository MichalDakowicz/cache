import { localPasswordAt, savePasswordAt } from '@cache/core';
import { recordActivity, recordCheck } from './activity';
import { clearAppLocked } from './appLocked';
import { setLockState } from './lockStore';

/** Only this device's own record counts: a password typed on another device says nothing here. */
export const lastPasswordAt = (): number | null => localPasswordAt(localStorage);

export const rememberPassword = (now: number): void => savePasswordAt(localStorage, now);

/** A sign-in is a password typed here: it seeds the record and opens, so it never locks at once. */
export function passwordTyped(now: number): void {
  rememberPassword(now);
  clearAppLocked(localStorage);
  // an old stored activity time must not idle-lock a session that just began
  recordActivity(localStorage, now, true);
  recordCheck(localStorage, now);
  setLockState({ phase: 'open' });
}
