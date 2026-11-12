import { describe, expect, it } from 'vitest';
import { extractParagraphs, extractTitle } from '../../../supabase/functions/_shared/html';
import { isBlockedIp } from '../../../supabase/functions/_shared/ssrf';
import { turnToMarkdown } from '../src/ai/format';

describe('hostile pages stay linear', () => {
  const big = (piece: string) => piece.repeat(Math.ceil((256 * 1024) / piece.length));
  const timeIt = (f: () => unknown): number => {
    const t = performance.now();
    f();
    return performance.now() - t;
  };

  it.each(['<!--', '<nav', '<main>', '<script>', '<p<p<p', '<nav ', '<!-- <nav> '])(
    'extracts 256 KB of %s quickly',
    (piece) => {
      expect(timeIt(() => extractParagraphs(big(piece)))).toBeLessThan(200);
    },
  );

  it.each(['<meta ', '<title>', '<meta property="og:title" ', '<title', '</title '])(
    'finds a title in 256 KB of %s quickly',
    (piece) => {
      expect(timeIt(() => extractTitle(big(piece)))).toBeLessThan(200);
    },
  );

  it('still reads the normal cases', () => {
    expect(extractTitle('<p>x</p><title>  A &amp; B </title>')).toBe('A & B');
    expect(extractTitle('<title>No close <title>x</title>')).toBe('No close <title>x');
    expect(extractParagraphs('<!doctype html><p>one</p><!-- <p>no</p> --><p>two</p>')).toEqual([
      'one',
      'two',
    ]);
    expect(extractParagraphs('<nav>a<nav>b</nav>kept</nav>after')).toEqual(['keptafter']);
    expect(extractParagraphs('<svg/><p>kept</p>')).toEqual(['kept']);
    expect(extractParagraphs('1 < 2 and <b>bold</b>')).toEqual(['1 < 2 and bold']);
  });
});

describe('NAT64 local-use prefix', () => {
  it('is refused whole, like the other special ranges', () => {
    expect(isBlockedIp('64:ff9b:1::1')).toBe(true);
    expect(isBlockedIp('64:ff9b:1:ffff::8.8.8.8')).toBe(true);
    expect(isBlockedIp('64:ff9b::10.0.0.1')).toBe(true);
    expect(isBlockedIp('64:ff9b::808:808')).toBe(false);
  });
});

describe('web titles in markdown links', () => {
  it('lose backslashes and backticks along with brackets', () => {
    const { body } = turnToMarkdown(
      {
        question: 'q',
        answer: '',
        sources: [
          {
            n: 1,
            kind: 'web',
            url: 'https://example.test/',
            host: 'example.test',
            title: 'a\\b`c[d]',
            snippet: '',
          },
        ],
      },
      { title: false, answer: false, markers: false, sources: true },
    );
    expect(body).toBe('## Sources\n- [abcd](https://example.test/) (example.test)');
  });
});
