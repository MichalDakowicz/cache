import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_POLICY, savePasswordAt, savePolicy, type DevicePolicy } from '@cache/core';
import type { AppLockMessage } from './appLockChannel';

const hear = vi.hoisted(() => ({
  fn: null as null | ((m: AppLockMessage) => void),
  sent: [] as unknown[],
}));
let policy: DevicePolicy;

vi.mock('./appLockChannel', () => ({
  broadcastAppLock: (m: unknown) => void hear.sent.push(m),
  onAppLockMessage: (cb: (m: AppLockMessage) => void) => {
    hear.fn = cb;
    return () => {
      hear.fn = null;
    };
  },
}));
vi.mock('./deviceStore', () => ({ currentPolicy: () => policy }));
vi.mock('./secretsSession', () => ({ lockSecrets: vi.fn() }));

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
});

const { appUnlocked, followOtherTabs, lockApp } = await import('./lockApp');
const { lockState, setLockState } = await import('./lockStore');

const DAY = 86_400_000;
let stop: () => void;

beforeEach(() => {
  localStorage.clear();
  hear.sent = [];
  policy = { ...DEFAULT_POLICY, open: 'none', passwordIntervalDays: 7 };
  savePolicy(localStorage, policy);
  savePasswordAt(localStorage, Date.now());
  setLockState({ phase: 'open' });
  stop = followOtherTabs();
});
afterEach(() => {
  stop();
  setLockState({ phase: 'checking' });
});

const say = (m: AppLockMessage) => hear.fn?.(m);

describe('Lock now and the kept lock', () => {
  it('locks, keeps the lock for reloads and tells the other tabs', () => {
    lockApp(15);
    expect(lockState()).toMatchObject({ phase: 'locked', method: 'password', idle: 15 });
    expect(localStorage.getItem('cache-app-locked')).toBe(
      JSON.stringify({ method: 'password', idle: 15 }),
    );
    expect(hear.sent).toEqual([{ kind: 'lock', idle: 15 }]);
    appUnlocked();
    expect(localStorage.getItem('cache-app-locked')).toBeNull();
    expect(hear.sent.at(-1)).toEqual({ kind: 'unlock' });
  });

  it('is cleared when the session ends', () => {
    lockApp();
    expect(localStorage.getItem('cache-app-locked')).not.toBeNull();
    setLockState({ phase: 'signed-out' });
    expect(localStorage.getItem('cache-app-locked')).toBeNull();
  });
});

describe('following other tabs', () => {
  it('locks when open, and only then', () => {
    say({ kind: 'lock', idle: 5 });
    expect(lockState()).toMatchObject({ phase: 'locked', idle: 5 });
    setLockState({ phase: 'checking' });
    say({ kind: 'lock' });
    expect(lockState().phase).toBe('checking');
    setLockState({ phase: 'signed-out' });
    say({ kind: 'lock' });
    expect(lockState().phase).toBe('signed-out');
  });

  it('unlocks only from locked, ignoring checking and signed-out', () => {
    setLockState({ phase: 'checking' });
    say({ kind: 'unlock' });
    expect(lockState().phase).toBe('checking');
    setLockState({ phase: 'signed-out' });
    say({ kind: 'unlock' });
    expect(lockState().phase).toBe('signed-out');
    setLockState({ phase: 'locked', method: 'password', reask: false });
    say({ kind: 'unlock' });
    expect(lockState().phase).toBe('open');
  });

  it('does not open when the password came due, and asks for it', () => {
    savePasswordAt(localStorage, Date.now() - 30 * DAY);
    setLockState({ phase: 'locked', method: 'biometric', reask: false });
    say({ kind: 'unlock' });
    expect(lockState()).toEqual({ phase: 'locked', method: 'password', reask: true });
  });
});
