import { isPermanentError } from '@cache/core';
import { isLocalError } from '../features/sync/localError';

/** `local`: this phone could not store the text; it stays pending and is tried again. */
export type FailKind = 'transient' | 'permanent' | 'local';

export const failKind = (error: unknown): FailKind =>
  isLocalError(error) ? 'local' : isPermanentError(error) ? 'permanent' : 'transient';
