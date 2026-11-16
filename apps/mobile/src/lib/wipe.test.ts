import { describe, expect, it } from 'vitest';
import { saveDeviceId, savePasswordAt, localDeviceId, localPasswordAt } from '@cache/core';
import { KEEP_ON_WIPE, forgetDeviceIdentity } from './wipe';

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
