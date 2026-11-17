import { describe, expect, it } from 'vitest';
import { ACTIVITY_WRITE_MS, shouldWriteActivity } from '@cache/core';
import { lastActivity, lastCheck, recordActivity, recordCheck } from './activity';

const NOW = Date.UTC(2026, 10, 11, 12);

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
