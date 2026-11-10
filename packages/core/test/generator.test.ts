import { describe, expect, it } from 'vitest';
import {
  estimateBits,
  generatePassword,
  GENERATOR_LENGTHS,
  strengthFill,
  strengthLabel,
} from '../src/secrets/generator';
import { WORDLIST } from '../src/secrets/wordlist';

describe('wordlist', () => {
  it('is the EFF large list: 7776 unique, lowercase words', () => {
    expect(WORDLIST).toHaveLength(7776);
    expect(new Set(WORDLIST).size).toBe(7776);
    expect(WORDLIST.every((w) => /^[a-z]+(-[a-z]+)?$/.test(w))).toBe(true);
    expect(WORDLIST[0]).toBe('abacus');
    expect(WORDLIST.at(-1)).toBe('zoom');
  });
});

describe('characters', () => {
  it('defaults to 18 characters with numbers and symbols', () => {
    const g = generatePassword();
    expect(g.value).toHaveLength(18);
    expect(g.bits).toBeCloseTo(18 * Math.log2(49 + 3 + 10 + 14), 5);
  });

  it('only uses the design pool', () => {
    for (let i = 0; i < 50; i++) {
      expect(generatePassword({ length: 64 }).value).toMatch(/^[a-zA-Z0-9!#$%&*+\-=?@^_~]{64}$/);
    }
  });

  it('drops numbers and symbols when off', () => {
    const g = generatePassword({ length: 40, numbers: false, symbols: false });
    expect(g.value).toMatch(/^[a-zA-Z]{40}$/);
    expect(g.bits).toBeCloseTo(40 * Math.log2(52), 5);
  });

  it('avoids l I O 0 1 exactly when asked', () => {
    for (let i = 0; i < 100; i++) {
      expect(generatePassword({ length: 64, avoidLookalikes: true }).value).not.toMatch(/[lIO01]/);
    }
    expect(generatePassword({ avoidLookalikes: true }).bits).toBeCloseTo(
      18 * Math.log2(49 + 8 + 14),
      5,
    );
    const seen = Array.from({ length: 200 }, () => generatePassword({ length: 64 }).value).join('');
    for (const ch of 'lIO01') expect(seen).toContain(ch);
  });

  it('never makes a look-alike with the switch on, for every length and switch combination', () => {
    const { min, max } = GENERATOR_LENGTHS.chars;
    let made = 0;
    for (let length = min; length <= max; length++) {
      for (const numbers of [true, false]) {
        for (const symbols of [true, false]) {
          for (let rep = 0; rep < 9; rep++) {
            const { value } = generatePassword({ length, numbers, symbols, avoidLookalikes: true });
            made++;
            // lowercase o stays, as in the design's pool: only 0 O l I 1 (and the bar) go
            expect(value).not.toMatch(/[0OlI1|]/);
            if (numbers) expect(value.replace(/[^0-9]/g, '')).toMatch(/^[2-9]*$/);
          }
        }
      }
    }
    expect(made).toBeGreaterThanOrEqual(2000);
  });

  it('clamps the length to the slider range', () => {
    expect(generatePassword({ length: 2 }).value).toHaveLength(GENERATOR_LENGTHS.chars.min);
    expect(generatePassword({ length: 500 }).value).toHaveLength(GENERATOR_LENGTHS.chars.max);
  });

  it('is not constant', () => {
    const set = new Set(Array.from({ length: 20 }, () => generatePassword().value));
    expect(set.size).toBe(20);
  });
});

describe('words', () => {
  it('defaults to 5 words, dashes and a number, at 12.9 bits a word', () => {
    const g = generatePassword({ mode: 'words' });
    expect(g.value).toMatch(/-\d{1,2}$/);
    expect(g.bits).toBeCloseTo(5 * 12.9, 5);
  });

  it('draws only from the list and clamps to 3..10', () => {
    const list = new Set(WORDLIST);
    const g = generatePassword({ mode: 'words', length: 3 });
    const body = g.value.replace(/-\d{1,2}$/, '');
    // Hyphenated list words make a split ambiguous, so check by rebuilding from the list.
    const ok = (rest: string, left: number): boolean =>
      left === 0
        ? rest === ''
        : [...list].some((w) => rest.startsWith(w) && ok(rest.slice(w.length + 1), left - 1));
    expect(ok(body + '-', 3) || ok(body, 3)).toBe(true);
    expect(generatePassword({ mode: 'words', length: 1 }).bits).toBeCloseTo(3 * 12.9, 5);
    expect(generatePassword({ mode: 'words', length: 99 }).bits).toBeCloseTo(10 * 12.9, 5);
  });
});

describe('pin', () => {
  it('defaults to 6 digits and clamps to 4..12', () => {
    const g = generatePassword({ mode: 'pin' });
    expect(g.value).toMatch(/^\d{6}$/);
    expect(g.bits).toBeCloseTo(6 * Math.log2(10), 5);
    expect(generatePassword({ mode: 'pin', length: 1 }).value).toHaveLength(4);
    expect(generatePassword({ mode: 'pin', length: 40 }).value).toHaveLength(12);
  });
});

describe('strength', () => {
  it('labels at the design thresholds', () => {
    expect(strengthLabel(0)).toBe('Weak');
    expect(strengthLabel(39.9)).toBe('Weak');
    expect(strengthLabel(40)).toBe('Fair');
    expect(strengthLabel(59.9)).toBe('Fair');
    expect(strengthLabel(60)).toBe('Strong');
    expect(strengthLabel(79.9)).toBe('Strong');
    expect(strengthLabel(80)).toBe('Very strong');
    expect(strengthLabel(300)).toBe('Very strong');
  });
  it('fills the bar up to 128 bits', () => {
    expect(strengthFill(64)).toBe(0.5);
    expect(strengthFill(500)).toBe(1);
  });
  it('estimates existing passwords', () => {
    expect(estimateBits('')).toBe(0);
    expect(estimateBits('abcd')).toBeCloseTo(4 * Math.log2(26), 5);
    expect(estimateBits('aA1!')).toBeCloseTo(4 * Math.log2(92), 5);
  });
});
