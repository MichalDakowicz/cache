import { ApiError } from '../request';

/** A write or read of this device's own copy failed (storage), not the network. */
export class LocalError extends Error {
  constructor(cause: unknown) {
    super('Local copy failed', { cause });
    this.name = 'LocalError';
  }
}

export const isLocalError = (e: unknown): boolean => e instanceof LocalError;

/** A server answer: it keeps its own kind, so the toast can tell a refusal from a storage failure. */
const fromServer = (e: unknown): boolean => e instanceof ApiError;

/**
 * Runs a local operation. A storage failure is a LocalError; an ApiError (a write
 * that waited for the server) stays what it is, so a refusal is told from a storage failure.
 */
export async function local<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    throw fromServer(e) ? e : new LocalError(e);
  }
}
