import { describe, expect, it } from 'vitest';
import { createEnterOnce, createKeyUps } from './enterOnce';

describe('one Enter per caret', () => {
  it('an input owns one Enter until it gets the caret again', () => {
    const once = createEnterOnce();
    expect(once.take()).toBe(true);
    expect(once.take()).toBe(false);
    once.arm();
    expect(once.take()).toBe(true);
  });
});

describe('hardware key-ups', () => {
  it('a late submit after a hardware key-up is its duplicate, once', () => {
    const ups = createKeyUps();
    ups.up(1000);
    expect(ups.claim(1060)).toBe(true);
    // a second press on the soft keyboard right after: no key-up is owed
    expect(ups.claim(1200)).toBe(false);
  });
  it('a soft keyboard sends no key-ups: every late submit is a second press', () => {
    const ups = createKeyUps();
    expect(ups.claim(10)).toBe(false);
    expect(ups.claim(20)).toBe(false);
  });
  it('two quick hardware presses each drop their own duplicate', () => {
    const ups = createKeyUps();
    ups.up(1000);
    ups.up(1005);
    expect(ups.claim(1055)).toBe(true);
    expect(ups.claim(1056)).toBe(true);
    expect(ups.claim(1057)).toBe(false);
  });
  it('a key-up whose duplicate never came expires', () => {
    const ups = createKeyUps(500);
    ups.up(1000);
    expect(ups.claim(1600)).toBe(false);
  });
});
