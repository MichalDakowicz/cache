import { isPermanentError } from '@cache/core';
import { toast } from '../../lib/toast';
import { isLocalError } from '../sync/localError';

/** `local`: this device could not store the text; it stays pending and is tried again. */
export type FailKind = 'transient' | 'permanent' | 'local';

export const failKind = (error: unknown): FailKind =>
  isLocalError(error) ? 'local' : isPermanentError(error) ? 'permanent' : 'transient';

export function toastSaveFailure(kind: FailKind): void {
  toast(kind === 'transient' ? 'Could not reach the server' : "Couldn't save. Copy your text.");
}
