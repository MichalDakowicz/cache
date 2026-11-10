import { isPermanentError } from '@cache/core';
import { toast } from '../../lib/toast';

export type FailKind = 'transient' | 'permanent';

export const failKind = (error: unknown): FailKind =>
  isPermanentError(error) ? 'permanent' : 'transient';

export function toastSaveFailure(kind: FailKind): void {
  toast(kind === 'permanent' ? "Couldn't save. Copy your text." : 'Could not reach the server');
}
