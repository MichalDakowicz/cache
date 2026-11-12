import { localOpenDays, openGate, type OpenGate } from '@cache/core';
import { currentPolicy } from './deviceStore';
import { lastPasswordAt } from './passwordAt';

/** What Cache asks for right now, from this device's own policy and records. */
export const currentGate = (now = Date.now()): OpenGate =>
  openGate({
    policy: currentPolicy(),
    lastPasswordAt: lastPasswordAt(),
    openDays: localOpenDays(localStorage),
    now,
  });

/** The password has come due: only the password will open Cache, whatever else just happened. */
export const passwordDue = (now = Date.now()): boolean => {
  const gate = currentGate(now);
  return gate.locked && gate.reask;
};
