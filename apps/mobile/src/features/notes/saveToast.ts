import { isPermanentError } from '@cache/core';
import { toast } from '../../ui/Toast';
import { isLocalError } from '../sync/localError';

/** `local`: this phone could not store the text; it stays pending and is tried again. */
export type FailKind = 'transient' | 'permanent' | 'local';

export const failKind = (error: unknown): FailKind =>
  isLocalError(error) ? 'local' : isPermanentError(error) ? 'permanent' : 'transient';

/** Seconds a refusal stays up when it offers Copy: long enough to take it. */
const COPY_SECONDS = 6;

/** `copy` puts the refused text on the clipboard; only a refusal that is final offers it. */
export function toastSaveFailure(kind: FailKind, copy?: () => void): void {
  if (kind === 'transient') return toast('Could not reach the server');
  const text = "Couldn't save. Copy your text.";
  if (kind === 'permanent' && copy) {
    toast(text, { seconds: COPY_SECONDS, action: { label: 'Copy', run: copy } });
  } else toast(text);
}

/** Runs a write and tells the owner when it fails. */
export const run = (work: Promise<unknown>): Promise<unknown> =>
  work.catch((e: unknown) => toastSaveFailure(failKind(e)));
