import { ApiError } from '../request';
import { isNetworkError } from './status';

/** A write or read of this device's own copy failed (storage), not the network. */
export class LocalError extends Error {
  constructor(cause: unknown) {
    super('Local copy failed', { cause });
    this.name = 'LocalError';
  }
}

export const isLocalError = (e: unknown): boolean => e instanceof LocalError;

/** A server answer or a missing network: it keeps its own kind, so the toast can tell them apart. */
const fromServer = (e: unknown): boolean => e instanceof ApiError || isNetworkError(e);

/**
 * Runs a local operation. A storage failure is a LocalError; a failure that came from the server
 * (a write that waited for it) stays what it is, so a refusal is told from a missing network.
 */
export async function local<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    throw fromServer(e) ? e : new LocalError(e);
  }
}
