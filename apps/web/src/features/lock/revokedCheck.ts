import { askDeviceRevoked, forgetDevice, localDeviceId, wipeIfRevoked } from '@cache/core';
import { wipeRevokedDevice } from './revokedCopy';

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
