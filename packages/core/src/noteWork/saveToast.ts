import { isPermanentError } from '../request';
import { isLocalError } from '../sync/localError';
import { REFUSED_COPY } from '../syncView/refused';

/** `local`: this device could not store the text; it stays pending and is tried again. */
export type FailKind = 'transient' | 'permanent' | 'local';

export const failKind = (error: unknown): FailKind =>
  isLocalError(error) ? 'local' : isPermanentError(error) ? 'permanent' : 'transient';

/** Seconds a refusal stays up when it offers Copy: long enough to take it. */
const COPY_SECONDS = 6;

type Toast = (
  text: string,
  options?: { seconds?: number; action?: { label: string; run: () => void } },
) => void;

/** What each app's `toast` is given when a save fails; the words live here once. */
export function createSaveToasts(toast: Toast) {
  /** `copy` puts the refused text on the clipboard; only a refusal that is final offers it. */
  function toastSaveFailure(kind: FailKind, copy?: () => void): void {
    if (kind === 'transient') return toast('Could not reach the server');
    if (kind === 'permanent' && copy) {
      toast(REFUSED_COPY, { seconds: COPY_SECONDS, action: { label: 'Copy', run: copy } });
    } else toast(REFUSED_COPY);
  }
  /** Runs a write and tells the user when it fails. */
  const run = (work: Promise<unknown>): Promise<unknown> =>
    work.catch((e: unknown) => toastSaveFailure(failKind(e)));
  return { toastSaveFailure, run };
}
