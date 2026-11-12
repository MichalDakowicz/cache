import { describe, expect, it } from 'vitest';
import { meaningQuery } from './meaningQuery';

describe('meaningQuery', () => {
  it('keeps plain words', () => {
    expect(meaningQuery('  Wifi   password ')).toBe('wifi password');
  });

  it('drops operators and unwraps phrases', () => {
    expect(meaningQuery('trip or holiday "new york"')).toBe('trip holiday new york');
  });

  it('is empty when anything is excluded', () => {
    expect(meaningQuery('trip -paris')).toBe('');
    expect(meaningQuery('-paris')).toBe('');
  });

  it('keeps a lone dash or a dash inside a phrase', () => {
    expect(meaningQuery('trip -')).toBe('trip');
    expect(meaningQuery('"-paris" trip')).toBe('paris trip');
  });

  it('is empty without positive terms', () => {
    expect(meaningQuery('  or  ')).toBe('');
    expect(meaningQuery('')).toBe('');
  });

  it('is cut to 500 characters', () => {
    expect(meaningQuery('word '.repeat(300)).length).toBeLessThanOrEqual(500);
    expect(meaningQuery(Array.from({ length: 200 }, (_, i) => `w${i}x`).join(' ')).length).toBe(
      500,
    );
  });
});
