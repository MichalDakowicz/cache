import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_POLICY, recordContact, type DevicePolicy } from '@cache/core';

const h = vi.hoisted(() => {
  const stored = new Map<string, string>();
  const kv = new Map<string, string>();
  const phone = {
    policy: null as unknown as DevicePolicy,
    phase: 'open',
    due: false,
    bio: null as Uint8Array | null,
    cancelled: false,
    appState: [] as ((active: boolean) => void)[],
    leave: [] as (() => void)[],
    /** The key bytes handed out by the last unlock, to see that they were zeroed. */
    raw: [] as Uint8Array[],
    duringCheck: () => {},
  };
  return { stored, kv, phone };
});

vi.mock('expo-secure-store', () => ({
  getItem: (k: string) => h.stored.get(k) ?? null,
  getItemAsync: async (k: string) => h.stored.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void h.stored.set(k, v),
  deleteItemAsync: async (k: string) => void h.stored.delete(k),
}));
vi.mock('../../../modules/secret-guard', () => ({
  biometricKey: {
    has: () => h.phone.bio !== null,
    save: async (bytes: Uint8Array) => ((h.phone.bio = bytes.slice()), true),
    load: vi.fn(async () => (h.phone.cancelled ? null : (h.phone.bio?.slice() ?? null))),
    clear: () => void (h.phone.bio = null),
  },
  secretClip: { copy: vi.fn(async () => true), clearNow: vi.fn(async () => {}) },
}));
vi.mock('../../native/appState', () => ({
  onAppState: (l: (active: boolean) => void) => (h.phone.appState.push(l), () => {}),
}));
vi.mock('../../native/storage', () => ({
  keyValue: {
    getItem: (k: string) => h.kv.get(k) ?? null,
    setItem: (k: string, v: string) => void h.kv.set(k, v),
    removeItem: (k: string) => void h.kv.delete(k),
  },
}));
vi.mock('../../native/network', () => ({ isOnline: () => true }));
vi.mock('../../boot', () => ({ nativeArgon2Ok: async () => true }));
vi.mock('../device/deviceSession', () => ({ sync: async () => {}, syncAfterAuth: async () => {} }));
vi.mock('../device/deviceState', () => ({
  currentPolicy: () => h.phone.policy,
  deviceStore: { get: () => ({ policy: h.phone.policy, biometricAvailable: true }) },
}));
vi.mock('../device/policy', () => ({
  changePolicy: vi.fn(async (patch: Partial<DevicePolicy>) => {
    h.phone.policy = { ...h.phone.policy, ...patch };
    return true;
  }),
}));
vi.mock('../lock/lockStore', () => ({
  lockState: () => ({ phase: h.phone.phase }),
  passwordDue: () => h.phone.due,
  onLeaveOpen: (cb: () => void) => (h.phone.leave.push(cb), () => {}),
}));
vi.mock('@cache/core', async (actual) => {
  const core = await actual<typeof import('@cache/core')>();
  return {
    ...core,
    getClient: () => ({}),
    confirmPasswordOrLocal: async () => {
      h.phone.duringCheck();
      return { result: 'ok', local: false };
    },
    isSecretsSetUp: async () => true,
    unlockSecrets: async (_: string, o: { onDataKey: (raw: Uint8Array) => void }) => {
      const raw = new Uint8Array(32).fill(7);
      h.phone.raw.push(raw);
      o.onDataKey(raw);
      return core.sessionFromRawKey(raw.slice());
    },
  };
});

import { biometricKey, secretClip } from '../../../modules/secret-guard';
import { changePolicy } from '../device/policy';
import { runForgetHooks } from '../sync/forgetHooks';
import './forget';
import { changeSecretsPolicy } from './policyChange';
import { lockSecrets, secretsSession } from './session';
import { secretsMethod, unlockFromDevice, unlockWithPassword } from './unlock';

const PLAIN = 'cache-secrets-key';
const DAY = 86_400_000;

const use = (secrets: DevicePolicy['secrets'], more: Partial<DevicePolicy> = {}) => {
  h.phone.policy = { ...DEFAULT_POLICY, secrets, ...more };
};
/** Which places hold the key right now. */
const kept = () => ({ plain: h.stored.has(PLAIN), fingerprint: h.phone.bio !== null });
const NOWHERE = { plain: false, fingerprint: false };
const settle = () => new Promise((r) => setImmediate(r));

beforeEach(() => {
  h.stored.clear();
  h.kv.clear();
  h.phone.phase = 'open';
  h.phone.due = false;
  h.phone.bio = null;
  h.phone.cancelled = false;
  h.phone.raw = [];
  h.phone.duringCheck = () => {};
  recordContact({ getItem: () => null, setItem: (k, v) => void h.kv.set(k, v) });
  lockSecrets();
  vi.clearAllMocks();
});
afterEach(() => vi.useRealTimers());

describe('where the key waits', () => {
  it.each([
    ['none', { plain: true, fingerprint: false }],
    ['biometric', { plain: false, fingerprint: true }],
    ['password', NOWHERE],
  ] as const)('%s', async (policy, places) => {
    use(policy);
    expect(await unlockWithPassword('pw')).toBe('ok');
    expect(secretsSession()).not.toBeNull();
    expect(kept()).toEqual(places);
    expect(h.phone.raw[0]?.every((b) => b === 0)).toBe(true);
    // the key is never in the app's own store, in any policy
    const key = Buffer.alloc(32, 7).toString('base64');
    expect([...h.kv.values()].join()).not.toContain(key);
    // as after a restart: only a kept key opens without the password
    lockSecrets();
    expect(await unlockFromDevice()).toBe(policy !== 'password');
  });

  it('is not kept when the secrets locked while the password was being checked', async () => {
    use('none');
    h.phone.duringCheck = () => lockSecrets();
    await unlockWithPassword('pw');
    expect(secretsSession()).toBeNull();
    expect(kept()).toEqual(NOWHERE);
  });
});

describe('the kept key is not enough', () => {
  beforeEach(async () => {
    use('biometric');
    await unlockWithPassword('pw');
    lockSecrets();
    vi.clearAllMocks();
  });

  it('asks for the password once a new finger destroyed the key', async () => {
    expect(secretsMethod()).toBe('biometric');
    h.phone.bio = null;
    expect(secretsMethod()).toBe('password');
    expect(await unlockFromDevice()).toBe(false);
  });

  it('asks for the password when the re-ask is due, without prompting', async () => {
    h.phone.due = true;
    expect(secretsMethod()).toBe('password');
    expect(await unlockFromDevice()).toBe(false);
    expect(biometricKey.load).not.toHaveBeenCalled();
  });

  it('asks for the password after too long offline', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 8 * DAY);
    expect(secretsMethod()).toBe('password');
    expect(await unlockFromDevice()).toBe(false);
  });

  it('opens nothing when the prompt is cancelled', async () => {
    h.phone.cancelled = true;
    expect(await unlockFromDevice()).toBe(false);
    expect(secretsSession()).toBeNull();
  });
});

describe('the window', () => {
  it('ends by the wall clock though no timer ran, and takes the copied secret with it', async () => {
    use('password', { secretsOpenMinutes: 1 });
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    await unlockWithPassword('pw');
    vi.mocked(secretClip.clearNow).mockClear();
    // a frozen process: the clock moved, its timers did not
    vi.setSystemTime(Date.now() + 61_000);
    expect(secretsSession()).toBeNull();
    h.phone.appState.forEach((l) => l(true));
    expect(secretClip.clearNow).toHaveBeenCalledOnce();
  });

  it('keeps running in the background', async () => {
    use('password', { secretsOpenMinutes: 1 });
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    await unlockWithPassword('pw');
    h.phone.appState.forEach((l) => l(false));
    expect(secretsSession()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(secretsSession()).toBeNull();
  });
});

describe('what drops the key', () => {
  beforeEach(async () => {
    use('none');
    await unlockWithPassword('pw');
  });

  it('an app lock locks and leaves it', async () => {
    h.phone.leave.forEach((l) => l());
    expect(secretsSession()).toBeNull();
    expect(kept().plain).toBe(true);
  });

  it('a wiped copy takes it', async () => {
    runForgetHooks();
    await settle();
    expect(secretsSession()).toBeNull();
    expect(kept()).toEqual(NOWHERE);
  });
});

describe('changing what this phone asks', () => {
  const lockedUnder = async (secrets: DevicePolicy['secrets']) => {
    use(secrets);
    await unlockWithPassword('pw');
    lockSecrets();
    vi.clearAllMocks();
  };

  it('takes nothing weaker from a locked phone without proof', async () => {
    await lockedUnder('password');
    expect(await changeSecretsPolicy('none')).toBe('needs-password');
    expect(await changeSecretsPolicy('biometric')).toBe('needs-password');
    expect(changePolicy).not.toHaveBeenCalled();
  });

  it('takes a cancelled fingerprint as no proof', async () => {
    await lockedUnder('biometric');
    h.phone.cancelled = true;
    expect(await changeSecretsPolicy('none')).toBe('needs-password');
    expect(kept()).toEqual({ plain: false, fingerprint: true });
  });

  it('moves the key at once', async () => {
    await lockedUnder('biometric');
    expect(await changeSecretsPolicy('none')).toBe('done');
    expect(kept()).toEqual({ plain: true, fingerprint: false });
    expect(await changeSecretsPolicy('biometric')).toBe('done');
    expect(kept()).toEqual({ plain: false, fingerprint: true });
    expect(await changeSecretsPolicy('password')).toBe('done');
    expect(kept()).toEqual(NOWHERE);
  });
});
