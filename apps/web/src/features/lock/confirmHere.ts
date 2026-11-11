import { confirmPasswordOrLocal, getClient, type ConfirmResult } from '@cache/core';
import { getSyncEngine } from '../sync/syncInstance';

async function serverOutOfReach(): Promise<boolean> {
  if (navigator.onLine === false) return true;
  try {
    return (await getSyncEngine()).status().offline;
  } catch {
    return false;
  }
}

/** The password check for this device: the server's, or the device's own while the server is out of reach. */
export async function confirmPasswordHere(password: string): Promise<ConfirmResult> {
  return confirmPasswordOrLocal(getClient(), password, localStorage, await serverOutOfReach());
}
