/**
 * The device id was forgotten by another tab (leave): this tab must reload to sign-in instead of
 * registering a new device with its still-valid token.
 */
export const deviceIdVanished = (inMemory: string | null, inStorage: string | null): boolean =>
  inMemory !== null && inStorage === null;
