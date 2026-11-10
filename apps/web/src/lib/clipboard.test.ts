import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLEAR_COPIED_MS,
  DEFERRED_WIPE_MS,
  announceCopies,
  watchNativeSecretCopies,
  clearCopiedSecret,
  copyPlain,
  copySecret,
} from './clipboard';
import { dismissToast } from './toast';

const written: string[] = [];
let focused = true;
const win = new EventTarget();
let selectionIn: unknown = null;
let focusIn: unknown = null;
const doc = Object.assign(new EventTarget(), {
  hasFocus: () => focused,
  getSelection: () => ({ anchorNode: selectionIn, focusNode: focusIn ?? selectionIn }),
});
const secretNode = { nodeType: 1, closest: (s: string) => (s === '[data-secret]' ? {} : null) };
const plainNode = { nodeType: 1, closest: () => null };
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

describe('copySecret', () => {
  it('copies, then clears after the delay', async () => {
    expect(await copySecret('hunter2', 'Password copied · clears in 30 s')).toBe(true);
    expect(written).toEqual(['hunter2']);
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS - 1);
    expect(written).toEqual(['hunter2']);
    await vi.advanceTimersByTimeAsync(1);
    expect(written).toEqual(['hunter2', '']);
  });

  it('a second copy restarts the countdown and clears once', async () => {
    await copySecret('one', 'x');
    await vi.advanceTimersByTimeAsync(20_000);
    await copySecret('two', 'x');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(written).toEqual(['one', 'two']);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(written).toEqual(['one', 'two', '']);
  });

  it('waits for focus when the page is not focused at that moment', async () => {
    await copySecret('hunter2', 'x');
    focused = false;
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS);
    expect(written).toEqual(['hunter2']);
    focused = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(written).toEqual(['hunter2', '']);
    win.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(0);
    expect(written).toEqual(['hunter2', '']);
  });

  it('clears at once when secrets lock, and not again later', async () => {
    await copySecret('hunter2', 'x');
    await clearCopiedSecret();
    expect(written).toEqual(['hunter2', '']);
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS);
    expect(written).toEqual(['hunter2', '']);
  });

  it('reports a refused write and arms nothing', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('no')) } });
    expect(await copySecret('hunter2', 'x')).toBe(false);
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS);
    expect(written).toEqual([]);
  });
});

describe('copying something else afterwards', () => {
  it.each(['copy', 'cut'])('a page %s event cancels the wipe', async (type) => {
    await copySecret('hunter2', 'x');
    doc.dispatchEvent(new Event(type));
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS);
    await clearCopiedSecret();
    expect(written).toEqual(['hunter2']);
  });

  it('a copy made before the secret does not count', async () => {
    doc.dispatchEvent(new Event('copy'));
    await copySecret('hunter2', 'x');
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS);
    expect(written).toEqual(['hunter2', '']);
  });

  it('a later secret is wiped again after an earlier one was replaced', async () => {
    await copySecret('one', 'x');
    doc.dispatchEvent(new Event('copy'));
    await copySecret('two', 'x');
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS);
    expect(written).toEqual(['one', 'two', '']);
  });
});

describe('a native copy of a secret field', () => {
  it('restarts the countdown instead of cancelling the wipe', async () => {
    await copySecret('hunter2', 'x');
    await vi.advanceTimersByTimeAsync(20_000);
    selectionIn = secretNode;
    doc.dispatchEvent(new Event('copy'));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(written).toEqual(['hunter2']);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(written).toEqual(['hunter2', '']);
  });

  it('counts a copy whose target sits inside a secret field', async () => {
    await copySecret('hunter2', 'x');
    const e = new Event('cut');
    Object.defineProperty(e, 'target', { value: secretNode });
    doc.dispatchEvent(e);
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS);
    expect(written).toEqual(['hunter2', '']);
  });

  it('still cancels for a copy outside any secret field', async () => {
    await copySecret('hunter2', 'x');
    selectionIn = plainNode;
    doc.dispatchEvent(new Event('copy'));
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS);
    expect(written).toEqual(['hunter2']);
  });
});

describe('only a revealed secret re-arms the wipe', () => {
  const copyIn = (target: unknown) => {
    const e = new Event('copy');
    Object.defineProperty(e, 'target', { value: target });
    doc.dispatchEvent(e);
  };
  const field = (selected: boolean, secret = false) => ({
    tagName: 'INPUT',
    selectionStart: 0,
    selectionEnd: selected ? 3 : 0,
    nodeType: 1,
    closest: (s: string) => (secret && s === '[data-secret]' ? {} : null),
  });

  it('a copy in a search field cancels the wipe even with a secret selected elsewhere', async () => {
    await copySecret('hunter2', 'x');
    selectionIn = secretNode;
    copyIn(field(true));
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS);
    expect(written).toEqual(['hunter2']);
  });

  it('a copy with nothing selected in a field leaves the wipe alone', async () => {
    await copySecret('hunter2', 'x');
    selectionIn = secretNode;
    copyIn(field(false));
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS);
    expect(written).toEqual(['hunter2', '']);
  });

  it('a revealed secret input still re-arms', async () => {
    await copySecret('hunter2', 'x');
    await vi.advanceTimersByTimeAsync(20_000);
    copyIn(field(true, true));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(written).toEqual(['hunter2']);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(written).toEqual(['hunter2', '']);
  });

  it('a selection reaching out of the secret does not re-arm', async () => {
    await copySecret('hunter2', 'x');
    selectionIn = secretNode;
    focusIn = plainNode;
    copyIn(plainNode);
    await vi.advanceTimersByTimeAsync(CLEAR_COPIED_MS);
    expect(written).toEqual(['hunter2']);
  });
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
