import { describe, expect, it } from 'vitest';
import { clearAppLocked, savedAppLock, saveAppLocked } from '../src/lock/appLocked';

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
};

describe('the kept app lock', () => {
  it('keeps the method and the idle setting, and clears', () => {
    const s = memory();
    expect(savedAppLock(s)).toBeNull();
    saveAppLocked(s, { method: 'biometric', idle: 15 });
    expect(savedAppLock(s)).toEqual({ method: 'biometric', idle: 15 });
    saveAppLocked(s, { method: 'password' });
    expect(savedAppLock(s)).toEqual({ method: 'password' });
    clearAppLocked(s);
    expect(savedAppLock(s)).toBeNull();
  });

  it('ignores anything that is not a lock', () => {
    const s = memory();
    s.setItem('cache-app-locked', 'nonsense');
    expect(savedAppLock(s)).toBeNull();
    s.setItem('cache-app-locked', JSON.stringify({ method: 'none' }));
    expect(savedAppLock(s)).toBeNull();
    s.setItem('cache-app-locked', JSON.stringify({ method: 'password', idle: -3 }));
    expect(savedAppLock(s)).toEqual({ method: 'password' });
  });
});
