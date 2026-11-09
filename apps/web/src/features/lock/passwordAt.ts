import { getClient, localPasswordAt, savePasswordAt, sessionSignInAt } from '@cache/core';

/** When the password was last typed here: this device's own record or the session's sign-in. */
export async function lastPasswordAt(): Promise<number | null> {
  const local = localPasswordAt(localStorage);
  const session = await sessionSignInAt(getClient());
  if (local === null) return session;
  return session === null ? local : Math.max(local, session);
}

export const rememberPassword = (now: number): void => savePasswordAt(localStorage, now);
