import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearDelayMs,
  clearsInText,
  DEFERRED_WIPE_MS,
  announceCopies,
  watchNativeSecretCopies,
  clearCopiedSecret,
  copyPlain,
  copySecret,
} from './clipboard';
import { dismissToast } from './toast';

/** The default setting. */
const CLEAR_COPIED_MS = 30_000;
const written: string[] = [];
let focused = true;
const win = new EventTarget();
let selectionIn: unknown = null;
let focusIn: unknown = null;
const doc = Object.assign(new EventTarget(), {
  hasFocus: () => focused,
  getSelection: () => ({ anchorNode: selectionIn, focusNode: focusIn ?? selectionIn }),
});
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  vi.useFakeTimers();
  written.length = 0;
  focused = true;
  selectionIn = null;
  focusIn = null;
  vi.stubGlobal('navigator', {
    clipboard: {
      writeText: (t: string) => {
        written.push(t);
        return Promise.resolve();
      },
    },
  });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
});

afterEach(async () => {
  focused = true;
  await clearCopiedSecret();
  dismissToast();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a secret copied by hand with no copy from Cache', () => {
  const field = (secret: boolean) => ({
    tagName: 'INPUT',
    selectionStart: 0,
    selectionEnd: 5,
    nodeType: 1,
    closest: (s: string) => (secret && s === '[data-secret]' ? {} : null),
  });
  const copyIn = (target: unknown) => {
    const e = new Event('copy');
    Object.defineProperty(e, 'target', { value: target });
    doc.dispatchEvent(e);
  };

  it('is wiped after the delay, silently', async () => {
    watchNativeSecretCopies(doc);
    copyIn(field(true));
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS - 1);
    expect(written).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(written).toEqual(['']);
  });

  it('is left alone when the field is not secret', async () => {
    watchNativeSecretCopies(doc);
    copyIn(field(false));
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS * 2);
    expect(written).toEqual([]);
  });
});

describe('a wipe that waited for focus', () => {
  it('still happens when focus returns within two minutes', async () => {
    await copySecret('hunter2', 'x');
    focused = false;
    await vi.advanceTimersByTimeAsync(DEFERRED_WIPE_MS - 1_000);
    focused = true;
    win.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(0);
    expect(written).toEqual(['hunter2', '']);
  });

  it('is dropped when focus returns later than that', async () => {
    await copySecret('hunter2', 'x');
    focused = false;
    await vi.advanceTimersByTimeAsync(DEFERRED_WIPE_MS + 1_000);
    focused = true;
    win.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(0);
    expect(written).toEqual(['hunter2']);
  });

  it('is also dropped when secrets lock after the limit', async () => {
    await copySecret('hunter2', 'x');
    focused = false;
    await vi.advanceTimersByTimeAsync(DEFERRED_WIPE_MS + 1_000);
    focused = true;
    await clearCopiedSecret();
    expect(written).toEqual(['hunter2']);
  });
});

describe('across Cache tabs', () => {
  it('a copy announced by another tab cancels the wipe', async () => {
    vi.useRealTimers();
    await copySecret('hunter2', 'x');
    const peer = new BroadcastChannel('cache-clipboard');
    peer.postMessage('copied');
    await sleep(50);
    peer.close();
    await clearCopiedSecret();
    expect(written).toEqual(['hunter2']);
  });

  it("announces this tab's secret copy and any native copy, without data", async () => {
    vi.useRealTimers();
    const seen: unknown[] = [];
    const peer = new BroadcastChannel('cache-clipboard');
    peer.onmessage = (e) => seen.push(e.data);
    announceCopies(doc);
    await copySecret('hunter2', 'x');
    doc.dispatchEvent(new Event('copy'));
    await sleep(50);
    peer.close();
    expect(seen).toEqual(['copied', 'copied']);
  });
});

describe('copyPlain', () => {
  it('drops a pending wipe, so the username survives', async () => {
    await copySecret('hunter2', 'x');
    expect(await copyPlain('qa-user', 'Username copied')).toBe(true);
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS * 2);
    expect(written).toEqual(['hunter2', 'qa-user']);
  });

  it('tells other tabs, and reports a refused write', async () => {
    vi.useRealTimers();
    const heard: unknown[] = [];
    const peer = new BroadcastChannel('cache-clipboard');
    peer.onmessage = (e) => heard.push(e.data);
    expect(await copyPlain('a', 'x')).toBe(true);
    await sleep(30);
    peer.close();
    expect(heard.length).toBe(1);
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('no')) } });
    expect(await copyPlain('b', 'x')).toBe(false);
  });
});

describe('the chosen clear delay', () => {
  const chosen = (seconds: number) =>
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify({ clipboardClearSeconds: seconds }),
    });

  it('words the toast phrase', () => {
    expect([15, 30, 60].map(clearsInText)).toEqual([
      'clears in 15 s',
      'clears in 30 s',
      'clears in 1 min',
    ]);
  });

  it('falls back to 30 seconds without a saved choice', () => {
    expect(clearDelayMs()).toBe(30_000);
  });

  it('wipes after the chosen time, for the next copy', async () => {
    chosen(15);
    await copySecret('hunter2', 'x');
    await vi.advanceTimersByTimeAsync(14_999);
    expect(written).toEqual(['hunter2']);
    await vi.advanceTimersByTimeAsync(1);
    expect(written).toEqual(['hunter2', '']);
    chosen(60);
    await copySecret('again', 'x');
    await vi.advanceTimersByTimeAsync(59_999);
    expect(written).toEqual(['hunter2', '', 'again']);
    await vi.advanceTimersByTimeAsync(1);
    expect(written.at(-1)).toBe('');
  });
});
