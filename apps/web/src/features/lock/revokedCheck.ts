import { askDeviceRevoked, forgetDevice, localDeviceId } from '@cache/core';
import { wipeRevokedDevice } from './revokedCopy';

interface Deps {
  server: string | null;
  deviceId: string | null;
  ask: (server: string, deviceId: string) => Promise<boolean | null>;
  wipe: () => Promise<void>;
}

/**
 * The session is gone: was this device removed in Settings → Devices? Only a clear yes wipes; no
 * answer or a no keeps the copy, the queue and the drafts for the next sign-in.
 */
export async function wipeIfRevoked(d: Deps): Promise<boolean> {
  if (!d.server || !d.deviceId) return false;
  if ((await d.ask(d.server, d.deviceId)) !== true) return false;
  await d.wipe();
  return true;
}

let checking: Promise<boolean> | null = null;

/** A check still on its way, so a sign-in can wait for it before it registers anything. */
export const revokedCheckInFlight = (): Promise<boolean> => checking ?? Promise.resolve(false);

/** Every place that finds the session gone asks once, together. */
export function checkRevokedAndWipe(): Promise<boolean> {
  checking ??= wipeIfRevoked({
    server: readServer(),
    deviceId: localDeviceId(localStorage),
    ask: (server, id) => askDeviceRevoked(server, id),
    wipe: async () => {
      await wipeRevokedDevice();
      forgetDevice(localStorage);
    },
  })
    .catch(() => false)
    .finally(() => {
      checking = null;
    });
  return checking;
}

function readServer(): string | null {
  try {
    return localStorage.getItem('cache-server');
  } catch {
    return null;
  }
}
