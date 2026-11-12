import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCopiedSecret, copySecret } from './clipboard';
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
const secretNode = { nodeType: 1, closest: (s: string) => (s === '[data-secret]' ? {} : null) };
const plainNode = { nodeType: 1, closest: () => null };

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
