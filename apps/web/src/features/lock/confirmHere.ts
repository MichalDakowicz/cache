import { confirmPasswordOrLocal, getClient, type PasswordCheck } from '@cache/core';

/**
 * The password check for this device: the server's, or the device's own only when the browser
 * says it is offline or the call itself never got through. How long the sync engine has been
 * failing says nothing about the session, so it is not consulted.
 */
export async function checkPasswordHere(password: string): Promise<PasswordCheck> {
  return confirmPasswordOrLocal(getClient(), password, localStorage, navigator.onLine === false);
}
