import { toast } from './toast';

/** A copied password or env value is wiped from the clipboard after this long. */
export const CLEAR_COPIED_MS = 30_000;

let armed = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let stopWaiting: (() => void) | undefined;
let stopWatching: (() => void) | undefined;

/** Browsers only let a focused page write the clipboard. */
async function tryClear(): Promise<boolean> {
  if (!document.hasFocus()) return false;
  try {
    await navigator.clipboard.writeText('');
    return true;
  } catch {
    return false;
  }
}

function disarm(): void {
  armed = false;
  clearTimeout(timer);
  stopWaiting?.();
  stopWaiting = undefined;
  stopWatching?.();
  stopWatching = undefined;
}

/**
 * Whatever the user copies after the secret owns the clipboard now; wiping it would destroy
 * their copy. The page cannot read the clipboard, but it does see its own copy and cut events.
 */
function watchForOtherCopies(): void {
  const replaced = () => disarm();
  document.addEventListener('copy', replaced);
  document.addEventListener('cut', replaced);
  stopWatching = () => {
    document.removeEventListener('copy', replaced);
    document.removeEventListener('cut', replaced);
  };
}

function waitForFocus(): void {
  if (stopWaiting) return;
  const retry = () => {
    if (!armed) return;
    void tryClear().then((done) => {
      if (done) disarm();
    });
  };
  window.addEventListener('focus', retry);
  document.addEventListener('visibilitychange', retry);
  stopWaiting = () => {
    window.removeEventListener('focus', retry);
    document.removeEventListener('visibilitychange', retry);
  };
}

/** Overwrites the clipboard now, or as soon as the page is focused again. Safe to call any time. */
export async function clearCopiedSecret(): Promise<void> {
  if (!armed) return;
  clearTimeout(timer);
  if (await tryClear()) disarm();
  else waitForFocus();
}

/** Copies, shows the draining toast the caller worded, and wipes the clipboard later. */
export async function copySecret(text: string, toastCopy: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return false;
  }
  disarm();
  armed = true;
  watchForOtherCopies();
  timer = setTimeout(() => void clearCopiedSecret(), CLEAR_COPIED_MS);
  toast(toastCopy, { seconds: CLEAR_COPIED_MS / 1000 });
  return true;
}
