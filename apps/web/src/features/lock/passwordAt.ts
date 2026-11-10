import { localPasswordAt, savePasswordAt } from '@cache/core';
import { setLockState } from './lockStore';

/** Only this device's own record counts: a password typed on another device says nothing here. */
export const lastPasswordAt = (): number | null => localPasswordAt(localStorage);

export const rememberPassword = (now: number): void => savePasswordAt(localStorage, now);

/** A sign-in is a password typed here: it seeds the record and opens, so it never locks at once. */
export function passwordTyped(now: number): void {
  rememberPassword(now);
  setLockState({ phase: 'open' });
}
