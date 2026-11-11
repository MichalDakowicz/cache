import { describe, expect, it } from 'vitest';
import {
  cleanTitle,
  findLinks,
  firstLink,
  hostOf,
  isOnlyLink,
  linkAtOffset,
  normalizeUrl,
  opensOnClick,
  splitLinks,
} from './links';

describe('normalizeUrl', () => {
  it('accepts http(s) and adds https to www', () => {
    expect(normalizeUrl(' https://a.dev/x ')).toBe('https://a.dev/x');
    expect(normalizeUrl('http://a.dev/x?y=1#z')).toBe('http://a.dev/x?y=1#z');
    expect(normalizeUrl('www.a.dev')).toBe('https://www.a.dev');
  });
  it('strips the trailing slash only on bare origins', () => {
    expect(normalizeUrl('https://a.dev/')).toBe('https://a.dev');
    expect(normalizeUrl('https://a.dev/docs/')).toBe('https://a.dev/docs/');
    expect(normalizeUrl('https://a.dev/?q=1')).toBe('https://a.dev/?q=1');
  });
  it('refuses everything that is not a web address', () => {
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,x',
      'ftp://a.dev',
      'https://',
      'a.dev',
      '',
    ]) {
      expect(normalizeUrl(bad)).toBeNull();
    }
  });
});

describe('findLinks', () => {
  it('finds links with ranges and drops sentence punctuation', () => {
    const text = 'see https://a.dev/x, and www.b.dev.';
    expect(findLinks(text)).toEqual([
      { start: 4, end: 19, url: 'https://a.dev/x' },
      { start: 25, end: 34, url: 'https://www.b.dev' },
    ]);
  });
  it('keeps a closing paren that belongs to the address', () => {
    expect(findLinks('https://a.dev/w_(x)')[0]?.url).toBe('https://a.dev/w_(x)');
    expect(findLinks('(https://a.dev/x)')[0]?.url).toBe('https://a.dev/x');
  });
  it('ignores javascript:, data: and mid-word www', () => {
    expect(findLinks('javascript:alert(1) data:text/html,x awww.b.dev')).toEqual([]);
  });
  it('firstLink and hostOf', () => {
    expect(firstLink('a https://www.x.dev/p b https://y.dev')?.url).toBe('https://www.x.dev/p');
    expect(hostOf('https://www.x.dev/p')).toBe('x.dev');
  });
});

describe('linkAtOffset / splitLinks / isOnlyLink', () => {
  it('finds the link under the caret, edges included', () => {
    const t = 'go https://a.dev now';
    expect(linkAtOffset(t, 3)).toBe('https://a.dev');
    expect(linkAtOffset(t, 16)).toBe('https://a.dev');
    expect(linkAtOffset(t, 1)).toBeNull();
    expect(linkAtOffset(t, 18)).toBeNull();
  });
  it('splits into plain and link pieces', () => {
    expect(splitLinks('a www.b.dev c')).toEqual([
      { text: 'a ' },
      { text: 'www.b.dev', url: 'https://www.b.dev' },
      { text: ' c' },
    ]);
  });
  it('knows a note that is only a link', () => {
    expect(isOnlyLink(' https://a.dev/x ')).toBe(true);
    expect(isOnlyLink('https://a.dev/x and more')).toBe(false);
    expect(isOnlyLink('https://a.dev https://b.dev')).toBe(false);
  });
});

describe('cleanTitle', () => {
  it('folds whitespace and trims to 120', () => {
    expect(cleanTitle('  A \n  title ')).toBe('A title');
    expect(cleanTitle('x'.repeat(200))?.length).toBe(120);
    expect(cleanTitle('   ')).toBeNull();
    expect(cleanTitle(null)).toBeNull();
  });
});

describe('opensOnClick', () => {
  it('opens on a plain click outside the editor', () => {
    expect(opensOnClick(false, { ctrlKey: false, metaKey: false })).toBe(true);
  });
  it('needs Ctrl or Cmd inside the editor', () => {
    expect(opensOnClick(true, { ctrlKey: false, metaKey: false })).toBe(false);
    expect(opensOnClick(true, { ctrlKey: true, metaKey: false })).toBe(true);
    expect(opensOnClick(true, { ctrlKey: false, metaKey: true })).toBe(true);
  });
});
