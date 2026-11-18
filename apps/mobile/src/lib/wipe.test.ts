import { describe, expect, it } from 'vitest';
import { saveDeviceId, savePasswordAt, localDeviceId, localPasswordAt } from '@cache/core';
import {
  KEEP_ON_WIPE,
  REMOVED_KEY,
  WIPING_KEY,
  copyMustGo,
  forgetDeviceIdentity,
  runWipe,
} from './wipe';

const fake = (initial: Record<string, string>) => {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};

describe('forgetDeviceIdentity', () => {
  it('forgets the device identity and leaves the fresh session and config alone', () => {
    const store = fake({ 'cache-session': 's', 'cache-server-config': 'c', 'cache-server': 'x' });
    saveDeviceId(store, 'device-1');
    savePasswordAt(store, 5);
    forgetDeviceIdentity(store);
    expect(localDeviceId(store)).toBeNull();
    expect(localPasswordAt(store)).toBeNull();
    expect(store.getItem('cache-session')).toBe('s');
    expect(store.getItem('cache-server-config')).toBe('c');
    expect(store.getItem('cache-server')).toBe('x');
  });
});

describe('KEEP_ON_WIPE', () => {
  it('keeps neither the session nor the server config', () => {
    expect(KEEP_ON_WIPE).not.toContain('cache-session');
    expect(KEEP_ON_WIPE).not.toContain('cache-server-config');
  });
});

describe('copyMustGo', () => {
  it('wipes after a removal and after a wipe that was cut short', () => {
    expect(copyMustGo({ removedNotice: true, wipeUnfinished: false })).toBe(true);
    expect(copyMustGo({ removedNotice: false, wipeUnfinished: true })).toBe(true);
  });

  it('keeps the copy of a phone that never finished registering (no removal, no cut wipe)', () => {
    const store = fake({ 'cache-session': 's' });
    expect(localDeviceId(store)).toBeNull();
    expect(
      copyMustGo({
        removedNotice: store.getItem(REMOVED_KEY) !== null,
        wipeUnfinished: store.getItem(WIPING_KEY) !== null,
      }),
    ).toBe(false);
  });
});

describe('runWipe', () => {
  const keepOnly = (store: ReturnType<typeof fake>) =>
    [...store.data.keys()].forEach((k) => {
      if (!(KEEP_ON_WIPE as readonly string[]).includes(k)) store.data.delete(k);
    });

  it('leaves the removal notice and no marker once the wipe is whole', () => {
    const store = fake({ 'cache-session': 's' });
    runWipe(store, true, () => keepOnly(store));
    expect(store.getItem(REMOVED_KEY)).toBe('1');
    expect(store.getItem(WIPING_KEY)).toBeNull();
  });

  it('a removal killed mid-wipe leaves the marker, so the next sign-in wipes the copy', () => {
    const store = fake({ 'cache-session': 's' });
    expect(() =>
      runWipe(store, true, () => {
        keepOnly(store);
        throw new Error('killed before the copy was deleted');
      }),
    ).toThrow();
    expect(store.getItem(REMOVED_KEY)).toBeNull();
    expect(
      copyMustGo({ removedNotice: false, wipeUnfinished: store.getItem(WIPING_KEY) !== null }),
    ).toBe(true);
  });
});
