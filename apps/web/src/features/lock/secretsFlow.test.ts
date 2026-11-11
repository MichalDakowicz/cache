import { describe, expect, it, vi } from 'vitest';
import type { Policy, SecretSession } from '@cache/core';
import {
  begin,
  bindLockLifecycle,
  finishUnlock,
  isCurrent,
  keepKey,
  keyWithinLimit,
  openFromDevice,
  probeKey,
  SETTLE_MS,
  type FlowEnv,
} from './secretsFlow';
import { onLeaveOpen, onSignedOut, setLockState } from './lockStore';
import { shouldProbe } from './secretsRules';

const fakeSession = (): SecretSession =>
  ({ locked: false, lock: vi.fn() }) as unknown as SecretSession;
const KEY = {} as CryptoKey;

/** A device whose lock, policy and kept key the test moves by hand. */
function device(policy: Policy = 'none') {
  const s = { generation: 0, policy, phase: 'open' };
  const opened: SecretSession[] = [];
  const forgotten = vi.fn(async () => {});
  let broken = false;
  const env: FlowEnv = {
    generation: () => s.generation,
    policy: () => s.policy,
    phase: () => s.phase,
    loadKey: async () => KEY,
    forgetKey: forgotten,
    sessionFromKey: () => {
      if (broken) throw new Error('bad key');
      return fakeSession();
    },
    open: (session) => void opened.push(session),
  };
  return { s, env, opened, forgotten, breakKey: () => (broken = true) };
}
type Device = ReturnType<typeof device>;

describe('probe then open', () => {
  it('opens silently from the kept key under the nothing policy', async () => {
    const d = device();
    expect(await probeKey(d.env, begin(d.env), true)).toBe(true);
    expect(d.opened).toHaveLength(1);
  });

  it('only looks for the key under biometrics', async () => {
    const d = device('biometric');
    expect(await probeKey(d.env, begin(d.env), false)).toBe(true);
    expect(d.opened).toHaveLength(0);
  });

  it('opens nothing and reports stale when a lock lands while the key is read', async () => {
    const d = device();
    const started = begin(d.env);
    d.env.loadKey = async () => {
      d.s.generation += 1;
      return KEY;
    };
    expect(await probeKey(d.env, started, true)).toBe(false);
    expect(d.opened).toHaveLength(0);
  });

  it('forgets a key that does not open a session', async () => {
    const d = device();
    d.breakKey();
    expect(await openFromDevice(d.env, begin(d.env))).toBe(false);
    expect(d.forgotten).toHaveBeenCalledOnce();
  });

  it('a lock followed by a new look opens again under the nothing policy', async () => {
    const d = device();
    const first = begin(d.env);
    d.s.generation += 1;
    expect(await openFromDevice(d.env, first)).toBe(false);
    const idle = { phase: 'open', policy: 'none', probe: 'idle', hasSession: false } as const;
    expect(shouldProbe(idle)).toBe(true);
    expect(await openFromDevice(d.env, begin(d.env))).toBe(true);
  });
});

describe('a tab that is behind on the policy', () => {
  it('does not reopen silently once the saved policy asks for more', async () => {
    const d = device('none');
    const started = begin(d.env);
    d.s.policy = 'biometric';
    expect(isCurrent(d.env, started)).toBe(false);
    expect(await openFromDevice(d.env, started)).toBe(false);
    expect(d.opened).toHaveLength(0);
  });
});

describe('an unlock that finishes after the world moved', () => {
  it('opens when nothing moved', async () => {
    const d = device('password');
    const session = fakeSession();
    const keep = vi.fn(async () => {});
    expect(await finishUnlock(d.env, begin(d.env), session, keep)).toBe(true);
    expect(d.opened).toEqual([session]);
    expect(keep).toHaveBeenCalledOnce();
  });

  it.each([
    ['the app locked', (d: Device) => (d.s.phase = 'locked')],
    ['secrets locked', (d: Device) => (d.s.generation += 1)],
    ['the policy changed', (d: Device) => (d.s.policy = 'biometric')],
  ])('is dropped and its session locked when %s', async (_name, move) => {
    const d = device('password');
    const session = fakeSession();
    const started = begin(d.env);
    move(d);
    const keep = vi.fn(async () => {});
    expect(await finishUnlock(d.env, started, session, keep)).toBe(false);
    expect(session.lock).toHaveBeenCalledOnce();
    expect(d.opened).toHaveLength(0);
    expect(keep).not.toHaveBeenCalled();
  });

  it('is dropped when the move happens while the key is being kept', async () => {
    const d = device('none');
    const session = fakeSession();
    const started = begin(d.env);
    const keep = vi.fn(async () => {
      d.s.phase = 'locked';
    });
    expect(await finishUnlock(d.env, started, session, keep)).toBe(false);
    expect(session.lock).toHaveBeenCalledOnce();
    expect(d.opened).toHaveLength(0);
  });
});

describe('keeping the key', () => {
  /** Each list is read in order and then sticks on its last value. */
  const run = (live: Policy[], saved: Policy[]) => {
    const save = vi.fn(async () => {});
    const forget = vi.fn(async () => {});
    const next = (a: Policy[]) => () => (a.length > 1 ? a.shift()! : a[0]!);
    return {
      save,
      forget,
      go: () => keepKey({ live: next(live), saved: next(saved), save, forget }),
    };
  };

  it('writes while both policies keep a key', async () => {
    const r = run(['none'], ['biometric']);
    await r.go();
    expect(r.save).toHaveBeenCalledOnce();
    expect(r.forget).not.toHaveBeenCalled();
  });

  it('writes nothing when either policy is password', async () => {
    const r1 = run(['password'], ['none']);
    await r1.go();
    expect(r1.save).not.toHaveBeenCalled();
    const r2 = run(['none'], ['password']);
    await r2.go();
    expect(r2.save).not.toHaveBeenCalled();
  });

  it('forgets the key again when the saved policy moved to password during the write', async () => {
    const r = run(['none'], ['none', 'password']);
    await r.go();
    expect(r.save).toHaveBeenCalledOnce();
    expect(r.forget).toHaveBeenCalledOnce();
  });
});

describe('the lock lifecycle', () => {
  it('locks when the app leaves open; locks and forgets the key on sign-out from any phase', () => {
    setLockState({ phase: 'checking' });
    const lock = vi.fn();
    const forgetKey = vi.fn(async () => {});
    const stop = bindLockLifecycle({ onLeaveOpen, onSignedOut, lock, forgetKey });
    setLockState({ phase: 'open' });
    expect(lock).not.toHaveBeenCalled();
    setLockState({ phase: 'locked', method: 'password', reask: false });
    expect(lock).toHaveBeenCalledTimes(1);
    expect(forgetKey).not.toHaveBeenCalled();
    setLockState({ phase: 'signed-out' });
    expect(lock).toHaveBeenCalledTimes(2);
    expect(forgetKey).toHaveBeenCalledOnce();
    stop();
    setLockState({ phase: 'checking' });
    setLockState({ phase: 'signed-out' });
    expect(forgetKey).toHaveBeenCalledOnce();
  });
});

describe('the offline limit on the kept key', () => {
  const setup = (passed: () => boolean, settle: () => Promise<void> = async () => {}) => {
    const load = vi.fn(async () => KEY);
    const settleSpy = vi.fn(settle);
    return {
      load,
      settleSpy,
      run: () => keyWithinLimit({ limitPassed: passed, settle: settleSpy, load }),
    };
  };

  it('uses the kept key while the device has been in touch', async () => {
    const t = setup(() => false);
    expect(await t.run()).toBe(KEY);
    expect(t.settleSpy).not.toHaveBeenCalled();
  });

  it('does not use the kept key once the limit has passed, and never even reads it', async () => {
    const t = setup(() => true);
    expect(await t.run()).toBeNull();
    expect(t.load).not.toHaveBeenCalled();
  });

  it('gives a server that answers right now the chance to reset the limit first', async () => {
    let passed = true;
    const t = setup(
      () => passed,
      async () => {
        passed = false;
      },
    );
    expect(await t.run()).toBe(KEY);
    expect(t.settleSpy).toHaveBeenCalledOnce();
  });

  it('does not wait for a server that never answers', async () => {
    vi.useFakeTimers();
    try {
      const t = setup(
        () => true,
        () => new Promise(() => undefined),
      );
      const result = t.run();
      await vi.advanceTimersByTimeAsync(SETTLE_MS);
      expect(await result).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
