/** A write or read of this device's own copy failed (storage), not the network. */
export class LocalError extends Error {
  constructor(cause: unknown) {
    super('Local copy failed', { cause });
    this.name = 'LocalError';
  }
}

export const isLocalError = (e: unknown): boolean => e instanceof LocalError;

/** Runs a local operation; whatever it throws is a local failure. */
export async function local<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    throw new LocalError(e);
  }
}
