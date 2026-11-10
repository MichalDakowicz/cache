import { broadcastCopied, onRemoteCopy } from './clipboardChannel';
import { toast } from './toast';

/** A copied password or env value is wiped from the clipboard after this long. */
export const CLEAR_COPIED_MS = 30_000;
/** A wipe that had to wait for focus is dropped once the copy is older than this. */
export const DEFERRED_WIPE_MS = 120_000;

/** Revealed secret values carry this attribute, so copying one by hand keeps the wipe armed. */
const SECRET_FIELD = '[data-secret]';

let armed = false;
let copiedAt = 0;
let lastToast = '';
let timer: ReturnType<typeof setTimeout> | undefined;
let stopWaiting: (() => void) | undefined;
let stopWatching: (() => void) | undefined;
/** The armed wipe's reaction to a copy in another Cache tab. */
let remoteCopy: (() => void) | undefined;
onRemoteCopy(() => remoteCopy?.());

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

const tooOld = (): boolean => Date.now() - copiedAt > DEFERRED_WIPE_MS;

function elementOf(node: Node | null | undefined): Element | null {
  if (!node) return null;
  return node.nodeType === 1 ? (node as Element) : node.parentElement;
}

function inSecretField(e: Event): boolean {
  const hit = (n: Node | null | undefined) => !!elementOf(n)?.closest?.(SECRET_FIELD);
  return hit(e.target as Node | null) || hit(document.getSelection?.()?.anchorNode);
}

/** Starts the countdown over; the clipboard still holds a secret. */
function rearm(): void {
  clearTimeout(timer);
  copiedAt = Date.now();
  timer = setTimeout(() => void clearCopiedSecret(), CLEAR_COPIED_MS);
  toast(lastToast, { seconds: CLEAR_COPIED_MS / 1000 });
}

/**
 * Whatever the user copies after the secret owns the clipboard now; wiping it would destroy
 * their copy. The page cannot read the clipboard, but it does see its own copy and cut events,
 * and other Cache tabs announce theirs. Copying a secret field by hand is still a secret.
 */
function watchForOtherCopies(): void {
  const replaced = (e: Event) => (inSecretField(e) ? rearm() : disarm());
  const remote = () => disarm();
  document.addEventListener('copy', replaced);
  document.addEventListener('cut', replaced);
  remoteCopy = remote;
  stopWatching = () => {
    document.removeEventListener('copy', replaced);
    document.removeEventListener('cut', replaced);
    remoteCopy = undefined;
  };
}

/** Every copy made in this tab is announced, so another tab's pending wipe does not eat it. */
export function announceCopies(target: Pick<Document, 'addEventListener'>): void {
  target.addEventListener('copy', broadcastCopied);
  target.addEventListener('cut', broadcastCopied);
}
if (typeof document !== 'undefined') announceCopies(document);

function waitForFocus(): void {
  if (stopWaiting) return;
  const retry = () => {
    if (!armed) return;
    if (tooOld()) return disarm();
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

/** Overwrites the clipboard now, or as soon as the page is focused again (within a limit). Safe to call any time. */
export async function clearCopiedSecret(): Promise<void> {
  if (!armed) return;
  clearTimeout(timer);
  if (tooOld()) return disarm();
  if (await tryClear()) disarm();
  else waitForFocus();
}

/**
 * Copies something that is not a secret (a username). A pending wipe is dropped: the clipboard
 * is no longer holding the secret, and wiping it later would destroy this copy.
 */
export async function copyPlain(text: string, toastCopy: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return false;
  }
  disarm();
  broadcastCopied();
  toast(toastCopy);
  return true;
}

/** Copies, shows the draining toast the caller worded, and wipes the clipboard later. */
export async function copySecret(text: string, toastCopy: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return false;
  }
  disarm();
  broadcastCopied();
  armed = true;
  copiedAt = Date.now();
  lastToast = toastCopy;
  watchForOtherCopies();
  timer = setTimeout(() => void clearCopiedSecret(), CLEAR_COPIED_MS);
  toast(toastCopy, { seconds: CLEAR_COPIED_MS / 1000 });
  return true;
}
