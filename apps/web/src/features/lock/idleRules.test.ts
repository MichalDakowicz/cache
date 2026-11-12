import { describe, expect, it } from 'vitest';
import { lastActivity, lastCheck, recordActivity, recordCheck } from './activity';
import { ACTIVITY_WRITE_MS, shouldLock, shouldWriteActivity, sleptPast } from './idleRules';

const MIN = 60_000;
const NOW = Date.UTC(2026, 10, 11, 12);

describe('shouldLock', () => {
  it('locks once the whole limit has passed, not before', () => {
    expect(shouldLock(NOW, NOW - 15 * MIN + 1, 15)).toBe(false);
    expect(shouldLock(NOW, NOW - 15 * MIN, 15)).toBe(true);
    expect(shouldLock(NOW, NOW - 60 * MIN, 60)).toBe(true);
  });

  it('never locks on Never', () => {
    expect(shouldLock(NOW, NOW - 99 * 60 * MIN, 0)).toBe(false);
  });

  it('locks when the clock moved back by more than a minute', () => {
    expect(shouldLock(NOW, NOW + MIN + 1, 15)).toBe(true);
  });

  it('treats a time a little ahead as tab-to-tab skew', () => {
    expect(shouldLock(NOW, NOW + 1, 15)).toBe(false);
    expect(shouldLock(NOW, NOW + MIN, 15)).toBe(false);
  });
});

describe('sleptPast', () => {
  it('sees that no tab checked or saw the user for the limit, and ignores Never', () => {
    expect(sleptPast(NOW, NOW - 5 * MIN, NOW - 9 * MIN, 5)).toBe(true);
    expect(sleptPast(NOW, NOW - 4 * MIN, NOW - 9 * MIN, 5)).toBe(false);
    expect(sleptPast(NOW, NOW - 999 * MIN, NOW - 999 * MIN, 0)).toBe(false);
  });

  it('does not lock a tab whose own clock was frozen while another tab was active', () => {
    expect(sleptPast(NOW, NOW - MIN, NOW - 60 * MIN, 5)).toBe(false);
  });

  it('sleep shows in the check time even if the pointer was recorded after waking', () => {
    expect(sleptPast(NOW, NOW - 60 * MIN, NOW, 5)).toBe(true);
  });

  it('falls back to activity while no check was ever written', () => {
    expect(sleptPast(NOW, null, NOW - 9 * MIN, 5)).toBe(true);
    expect(sleptPast(NOW, null, NOW - MIN, 5)).toBe(false);
  });

  it('knows nothing from nothing, and a future time is no sleep', () => {
    expect(sleptPast(NOW, null, null, 5)).toBe(false);
    expect(sleptPast(NOW, NOW + 10 * MIN, null, 5)).toBe(false);
  });
});

describe('activity sharing', () => {
  const memory = () => {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    };
  };

  it('writes at most once per throttle window, unless forced', () => {
    const s = memory();
    expect(lastActivity(s)).toBeNull();
    recordActivity(s, NOW, true);
    recordActivity(s, NOW + ACTIVITY_WRITE_MS - 1);
    expect(lastActivity(s)).toBe(NOW);
    recordActivity(s, NOW + ACTIVITY_WRITE_MS);
    expect(lastActivity(s)).toBe(NOW + ACTIVITY_WRITE_MS);
    recordActivity(s, NOW + ACTIVITY_WRITE_MS + 1, true);
    expect(lastActivity(s)).toBe(NOW + ACTIVITY_WRITE_MS + 1);
  });

  it('decides the throttle from the last write', () => {
    expect(shouldWriteActivity(NOW, NOW - ACTIVITY_WRITE_MS)).toBe(true);
    expect(shouldWriteActivity(NOW, NOW - 1)).toBe(false);
  });

  it('writes at once when the clock stepped back', () => {
    expect(shouldWriteActivity(NOW, NOW + 1)).toBe(true);
  });

  it('shares the last check the same way', () => {
    const s = memory();
    expect(lastCheck(s)).toBeNull();
    recordCheck(s, NOW);
    expect(lastCheck(s)).toBe(NOW);
  });

  it('survives storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    };
    expect(lastActivity(broken)).toBeNull();
    expect(() => recordActivity(broken, NOW, true)).not.toThrow();
  });
});
