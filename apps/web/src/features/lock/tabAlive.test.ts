import { describe, expect, it } from 'vitest';
import { markOpenOnce, markTabAlive, takeOpenOnce } from './tabAlive';

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
};
const broken = {
  getItem: () => {
    throw new Error('no');
  },
  setItem: () => {
    throw new Error('no');
  },
  removeItem: () => {
    throw new Error('no');
  },
};

describe('markTabAlive', () => {
  it('is a fresh open the first time and a reload after that', () => {
    const s = memory();
    expect(markTabAlive(s)).toBe(false);
    expect(markTabAlive(s)).toBe(true);
  });
  it('counts unreadable storage as fresh', () => {
    expect(markTabAlive(broken)).toBe(false);
  });
});

describe('open once', () => {
  it('is taken exactly once', () => {
    const s = memory();
    expect(takeOpenOnce(s)).toBe(false);
    markOpenOnce(s);
    expect(takeOpenOnce(s)).toBe(true);
    expect(takeOpenOnce(s)).toBe(false);
  });
  it('survives storage that throws', () => {
    expect(() => markOpenOnce(broken)).not.toThrow();
    expect(takeOpenOnce(broken)).toBe(false);
  });
});
