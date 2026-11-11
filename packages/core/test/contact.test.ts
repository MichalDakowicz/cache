import { describe, expect, it } from 'vitest';
import { OFFLINE_LIMIT_MS, offlineLimitPassed, recordContact } from '../src/devices';

const NOW = Date.UTC(2026, 10, 11, 12);
const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    map,
  };
};

describe('the offline limit', () => {
  it('is seven days', () => {
    expect(OFFLINE_LIMIT_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it('is not passed after recent contact, and is passed once the limit has gone by', () => {
    const storage = memory();
    recordContact(storage, NOW - OFFLINE_LIMIT_MS + 1);
    expect(offlineLimitPassed(storage, NOW)).toBe(false);
    recordContact(storage, NOW - OFFLINE_LIMIT_MS);
    expect(offlineLimitPassed(storage, NOW)).toBe(true);
  });

  it('is reset by new contact', () => {
    const storage = memory();
    recordContact(storage, NOW - 30 * 24 * 60 * 60 * 1000);
    expect(offlineLimitPassed(storage, NOW)).toBe(true);
    recordContact(storage, NOW);
    expect(offlineLimitPassed(storage, NOW)).toBe(false);
  });

  it('counts as passed with no record, a bad one, or one from the future', () => {
    const storage = memory();
    expect(offlineLimitPassed(storage, NOW)).toBe(true);
    storage.setItem('cache-last-contact', 'soon');
    expect(offlineLimitPassed(storage, NOW)).toBe(true);
    recordContact(storage, NOW + 1000);
    expect(offlineLimitPassed(storage, NOW)).toBe(true);
  });

  it('keeps nothing but a timestamp', () => {
    const storage = memory();
    recordContact(storage, NOW);
    expect([...storage.map.values()]).toEqual([String(NOW)]);
  });

  it('falls back to a passed limit when storage is unavailable', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(() => recordContact(broken, NOW)).not.toThrow();
    expect(offlineLimitPassed(broken, NOW)).toBe(true);
  });
});
