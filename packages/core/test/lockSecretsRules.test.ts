import { describe, expect, it } from 'vitest';
import type { SecretsErrorCode } from '../src';
import {
  isExpired,
  keepsKey,
  mayKeepKey,
  probeStillValid,
  shouldProbe,
  unlockFailure,
} from '../src/lock/secretsRules';

const idle = { phase: 'open', policy: 'none', probe: 'idle', hasSession: false } as const;

describe('shouldProbe', () => {
  it('looks for a kept key once the app is open', () => {
    expect(shouldProbe(idle)).toBe(true);
    expect(shouldProbe({ ...idle, policy: 'biometric' })).toBe(true);
  });

  it.each(['checking', 'locked', 'signed-out'])('never while the app is %s', (phase) => {
    expect(shouldProbe({ ...idle, phase })).toBe(false);
  });

  it('not for the password policy, a running or finished probe, or an open session', () => {
    expect(shouldProbe({ ...idle, policy: 'password' })).toBe(false);
    expect(shouldProbe({ ...idle, probe: 'running' })).toBe(false);
    expect(shouldProbe({ ...idle, probe: 'done' })).toBe(false);
    expect(shouldProbe({ ...idle, hasSession: true })).toBe(false);
  });
});

describe('probeStillValid', () => {
  const same = {
    startedGeneration: 3,
    generation: 3,
    startedPolicy: 'none',
    policy: 'none',
    phase: 'open',
  } as const;

  it('holds when nothing moved', () => expect(probeStillValid(same)).toBe(true));
  it('drops after a lock', () => expect(probeStillValid({ ...same, generation: 4 })).toBe(false));
  it('drops after a policy change', () =>
    expect(probeStillValid({ ...same, policy: 'password' })).toBe(false));
  it('drops once the app is no longer open', () =>
    expect(probeStillValid({ ...same, phase: 'locked' })).toBe(false));
});

describe('isExpired', () => {
  it('ends exactly at the deadline', () => {
    expect(isExpired(1000, 999)).toBe(false);
    expect(isExpired(1000, 1000)).toBe(true);
    expect(isExpired(1000, 90_000)).toBe(true);
  });
  it('never for an unlimited session', () => expect(isExpired(0, 9e12)).toBe(false));
});

describe('key keeping', () => {
  it('keeps a key only for nothing and biometrics', () => {
    expect(keepsKey('none')).toBe(true);
    expect(keepsKey('biometric')).toBe(true);
    expect(keepsKey('password')).toBe(false);
  });
  it('needs the live and the saved policy to agree', () => {
    expect(mayKeepKey('none', 'none')).toBe(true);
    expect(mayKeepKey('none', 'password')).toBe(false);
    expect(mayKeepKey('password', 'biometric')).toBe(false);
  });
});

describe('unlockFailure', () => {
  it('an unreachable server stays unreachable', () =>
    expect(unlockFailure('request-failed')).toBe('unreachable'));

  it.each(['wrong-password', 'corrupt', 'inconsistent', 'not-setup'] as SecretsErrorCode[])(
    '%s after sign-in accepted the password is a broken vault',
    (code) => expect(unlockFailure(code)).toBe('vault-broken'),
  );

  it('other codes are not this board to show', () => {
    expect(unlockFailure('locked')).toBeNull();
    expect(unlockFailure('invalid-totp')).toBeNull();
  });
});
