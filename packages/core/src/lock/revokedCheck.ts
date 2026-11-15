export interface RevokedDeps {
  server: string | null;
  deviceId: string | null;
  ask: (server: string, deviceId: string) => Promise<boolean | null>;
  wipe: () => Promise<void>;
}

/**
 * The session is gone: was this device removed in Settings → Devices? Only a clear yes wipes; no
 * answer or a no keeps the copy, the queue and the drafts for the next sign-in.
 */
export async function wipeIfRevoked(d: RevokedDeps): Promise<boolean> {
  if (!d.server || !d.deviceId) return false;
  if ((await d.ask(d.server, d.deviceId)) !== true) return false;
  await d.wipe();
  return true;
}
