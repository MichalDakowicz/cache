import { secretClip } from '../../../modules/secret-guard';
import { copyToClipboard } from '../../native/clipboard';
import { toast } from '../../ui/Toast';
import { currentPolicy } from '../device/deviceState';

/** For a password or a hidden value: kept out of Android's preview and cleared again on time. */
export async function copySecret(text: string, done: string): Promise<void> {
  const seconds = currentPolicy().clipboardClearSeconds;
  if (!(await secretClip.copy(text, seconds * 1000).catch(() => false))) return;
  const clears = seconds === 60 ? 'clears in 1 min' : `clears in ${seconds} s`;
  toast(`${done} · ${clears}`, { seconds });
}

/** A username or a code: stays on the clipboard. */
export async function copyPlain(text: string, done: string): Promise<void> {
  if (await copyToClipboard(text)) toast(done);
}
