import { DEFAULT_POLICY, localPolicy } from '@cache/core';
import { broadcastCopied, onRemoteCopy } from './clipboardChannel';
import { toast } from './toast';

/**
 * A copied password or env value is wiped from the clipboard after the time chosen on this device.
 * Read at each copy, so a new setting applies from the next one.
 */
export function clearDelayMs(): number {
  try {
    return localPolicy(localStorage).clipboardClearSeconds * 1000;
  } catch {
    return DEFAULT_POLICY.clipboardClearSeconds * 1000;
  }
}

/** The toast's phrase for the current setting: "clears in 15 s", "clears in 1 min". */
export const clearsInText = (seconds: number): string =>
  seconds === 60 ? 'clears in 1 min' : `clears in ${seconds} s`;
export const clearsIn = (): string => clearsInText(clearDelayMs() / 1000);

/** A wipe that had to wait for focus is dropped once the copy is older than this (the longest delay is 60 s). */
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

const inSecret = (n: Node | null | undefined): boolean => !!elementOf(n)?.closest?.(SECRET_FIELD);

type Field = Element & { selectionStart?: number | null; selectionEnd?: number | null };

/** A text field owns its selection; the page's own selection says nothing about a copy made in it. */
function textField(target: EventTarget | null): Field | null {
  const el = target as Element | null;
  return el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' ? el : null;
}

/**
 * What a copy or cut did to the clipboard: `secret` when it copied a revealed secret value,
 * `nothing` when it copied no text (an empty selection leaves the clipboard as it was), else
 * `other`. Only an element carrying data-secret counts, never a container around one.
 */
function copyKind(e: Event): 'secret' | 'other' | 'nothing' {
  const field = textField(e.target);
  if (field) {
    if (field.selectionStart === field.selectionEnd) return 'nothing';
    return inSecret(field) ? 'secret' : 'other';
  }
  const sel = document.getSelection?.();
  if (sel?.isCollapsed) return 'nothing';
  const anchor = sel?.anchorNode;
  const inside =
    inSecret(e.target as Node | null) || (inSecret(anchor) && inSecret(sel?.focusNode ?? anchor));
  return inside ? 'secret' : 'other';
}

/** Starts the countdown over; the clipboard still holds a secret. */
function rearm(): void {
  clearTimeout(timer);
  copiedAt = Date.now();
  const delay = clearDelayMs();
  timer = setTimeout(() => void clearCopiedSecret(), delay);
  if (lastToast) toast(lastToast, { seconds: delay / 1000 });
}

/**
 * Whatever the user copies after the secret owns the clipboard now; wiping it would destroy
 * their copy. The page cannot read the clipboard, but it does see its own copy and cut events,
 * and other Cache tabs announce theirs. Copying a secret field by hand is still a secret.
 */
function watchForOtherCopies(): void {
  const replaced = (e: Event) => {
    const kind = copyKind(e);
    if (kind === 'secret') rearm();
    else if (kind === 'other') disarm();
  };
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

/**
 * A secret copied by hand (select all, Ctrl C in a revealed or CSS-masked field) is on the
 * clipboard without Cache having written it: it gets the same wipe, without a toast.
 */
export function watchNativeSecretCopies(target: Pick<Document, 'addEventListener'>): void {
  const onCopy = (e: Event) => {
    if (armed || copyKind(e) !== 'secret') return;
    armed = true;
    copiedAt = Date.now();
    lastToast = '';
    watchForOtherCopies();
    timer = setTimeout(() => void clearCopiedSecret(), clearDelayMs());
  };
  target.addEventListener('copy', onCopy);
  target.addEventListener('cut', onCopy);
}
if (typeof document !== 'undefined') watchNativeSecretCopies(document);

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
  const delay = clearDelayMs();
  timer = setTimeout(() => void clearCopiedSecret(), delay);
  toast(toastCopy, { seconds: delay / 1000 });
  return true;
}
