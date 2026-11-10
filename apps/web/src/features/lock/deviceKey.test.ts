import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OPEN_TIMEOUT_MS, forgetDeviceKey, loadDeviceKey, saveDeviceKey } from './deviceKey';

interface FakeRequest {
  result: { close: () => void };
  error: null;
  onsuccess?: () => void;
  onerror?: () => void;
  onblocked?: () => void;
  onupgradeneeded?: () => void;
}

let request: FakeRequest;
let closed: number;

beforeEach(() => {
  closed = 0;
  request = { result: { close: () => (closed += 1) }, error: null };
  vi.useFakeTimers();
  vi.stubGlobal('indexedDB', { open: () => request });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a stalled IndexedDB', () => {
  it('reads as no key only after the timeout', async () => {
    let settled = false;
    const found = loadDeviceKey().then((key) => {
      settled = true;
      return key;
    });
    await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS - 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await found).toBeNull();
  });

  it('reads as no key at once when the open is blocked', async () => {
    const found = loadDeviceKey();
    request.onblocked?.();
    expect(await found).toBeNull();
  });

  it('closes a connection that arrives after giving up', async () => {
    const found = loadDeviceKey();
    await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS);
    await found;
    request.onsuccess?.();
    expect(closed).toBe(1);
  });

  it('saving and forgetting never throw', async () => {
    const save = saveDeviceKey({} as CryptoKey);
    const forget = forgetDeviceKey();
    await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS);
    await expect(save).resolves.toBeUndefined();
    await expect(forget).resolves.toBeUndefined();
  });
});
