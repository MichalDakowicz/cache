import { failKind, type FailKind } from '../../lib/failKind';
import { toast } from '../../ui/Toast';

export { failKind, type FailKind };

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
