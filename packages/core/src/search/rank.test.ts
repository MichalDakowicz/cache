import { describe, expect, it } from 'vitest';
import { makeSnippet } from './rank';

describe('makeSnippet', () => {
  it('returns short bodies whole, whitespace collapsed, hits marked', () => {
    expect(makeSnippet('a\n\n b', ['b'])).toBe('a b');
  });
  it('centres long bodies on the first hit with ellipses', () => {
    const body = `${'x '.repeat(100)}needle ${'y '.repeat(100)}`;
    const s = makeSnippet(body, ['needle']);
    expect(s.startsWith('…')).toBe(true);
    expect(s.endsWith('…')).toBe(true);
    expect(s).toContain('needle');
  });
  it('starts at the top when only the title matched', () => {
    expect(makeSnippet('hello world', ['zzz'])).toBe('hello world');
  });
});
