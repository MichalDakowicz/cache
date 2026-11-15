import { describe, expect, it } from 'vitest';
import { isSensitiveUrl, proseLink, rowLink } from '../src/noteView/linkPrivacy';

describe('isSensitiveUrl', () => {
  it('flags single-use query parameters, in any case', () => {
    const params = ['token=1', 'Access_Token=1', 'code=x', 'KEY=1', 'a=1&sig=2', 'otp=1', 'pass=1'];
    for (const q of params) expect(isSensitiveUrl(`https://a.dev/p?${q}`)).toBe(true);
  });
  it('flags private paths', () => {
    const paths = ['/reset/abc', '/account/verify', '/invite/x', '/magic-link', '/login/z'];
    for (const p of [...paths, '/oauth/cb', '/Confirm?x']) {
      expect(isSensitiveUrl(`https://a.dev${p}`)).toBe(true);
    }
  });
  it('flags a token in the fragment', () => {
    expect(isSensitiveUrl('https://a.dev/cb#access_token=1&x=2')).toBe(true);
  });
  it('lets ordinary links through', () => {
    expect(isSensitiveUrl('https://a.dev/docs?page=2&q=keys')).toBe(false);
    expect(isSensitiveUrl('https://a.dev/login')).toBe(false);
    expect(isSensitiveUrl('https://a.dev/')).toBe(false);
  });
});

describe('proseLink', () => {
  it('ignores fences and inline code', () => {
    expect(proseLink('```\nhttps://a.dev/x\n```')).toBeNull();
    expect(proseLink('run `curl https://a.dev/x` now')).toBeNull();
    expect(proseLink('```\nhttps://a.dev/x\n```\nand https://b.dev')?.url).toBe('https://b.dev/');
  });
});

describe('rowLink', () => {
  it('asks only about a safe link outside code', () => {
    expect(rowLink('see https://a.dev/x')).toEqual({ url: 'https://a.dev/x', ask: true });
    expect(rowLink('https://a.dev/r?token=1')).toEqual({
      url: 'https://a.dev/r?token=1',
      ask: false,
    });
  });
  it('shows a link in code, without asking', () => {
    expect(rowLink('no link', 'curl https://a.dev/x')).toEqual({
      url: 'https://a.dev/x',
      ask: false,
    });
    expect(rowLink('`https://a.dev/x`')).toEqual({ url: 'https://a.dev/x', ask: false });
  });
  it('is null without a link', () => expect(rowLink('nothing')).toBeNull());
});
