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

describe('forgetting the kept key', () => {
  it('leaves the answer unknown when the database never opened', async () => {
    vi.resetModules();
    const fresh = await import('./deviceKey');
    expect(fresh.keptKey()).toBe('unknown');
    const forget = fresh.forgetDeviceKey();
    await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS);
    await forget;
    expect(fresh.keptKey()).toBe('unknown');
  });

  it('says there is no key once the delete went through', async () => {
    vi.resetModules();
    const fresh = await import('./deviceKey');
    const forget = fresh.forgetDeviceKey();
    const tx: { oncomplete?: () => void; objectStore: () => unknown } = {
      objectStore: () => ({ delete: () => ({ result: undefined }) }),
    };
    request.onsuccess?.call(undefined);
    (request.result as unknown as { transaction: () => unknown }).transaction = () => {
      queueMicrotask(() => tx.oncomplete?.());
      return tx;
    };
    await forget;
    expect(fresh.keptKey()).toBe('no');
  });
});
