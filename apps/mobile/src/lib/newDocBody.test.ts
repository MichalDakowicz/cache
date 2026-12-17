import { describe, expect, it } from 'vitest';
import { isBlankNewDoc, newDocInitialBody } from './newDocBody';

describe('newDocInitialBody', () => {
  it('returns "# " when both title and body are empty or whitespace', () => {
    expect(newDocInitialBody('', '')).toBe('# ');
    expect(newDocInitialBody('   ', '\n  ')).toBe('# ');
  });

  it('turns a typed title and body into "# <title>\\n<body>"', () => {
    expect(newDocInitialBody('Roadmap', 'First line\nSecond line')).toBe(
      '# Roadmap\nFirst line\nSecond line',
    );
  });

  it('trims the title and keeps a trailing newline when body is empty', () => {
    expect(newDocInitialBody('  Roadmap  ', '')).toBe('# Roadmap\n');
    expect(newDocInitialBody('Roadmap', '   ')).toBe('# Roadmap\n');
  });

  it('keeps an empty heading line above the body when title is empty', () => {
    expect(newDocInitialBody('', 'First line')).toBe('# \nFirst line');
  });

  it('keeps the indentation of the first line and the trailing spaces of the last', () => {
    expect(newDocInitialBody('Plan', '  - nested\nend  ')).toBe('# Plan\n  - nested\nend  ');
  });

  it('drops only blank lines at either edge', () => {
    expect(newDocInitialBody('Plan', '\n  \n  first\n\nlast  \n \n')).toBe(
      '# Plan\n  first\n\nlast  ',
    );
  });

  it('drops edge lines of any whitespace, CRLF and no-break spaces too', () => {
    expect(newDocInitialBody('Plan', '\u00a0\r\n \r\n  first\r\nlast  \r\n\u00a0 \r\n')).toBe(
      '# Plan\n  first\r\nlast  ',
    );
    expect(newDocInitialBody('', '\u00a0\r\n')).toBe('# ');
  });
});

describe('isBlankNewDoc', () => {
  it('is only the empty heading a new doc starts with, never typed # text', () => {
    expect(isBlankNewDoc('# ')).toBe(true);
    expect(isBlankNewDoc('')).toBe(true);
    expect(isBlankNewDoc(' #\n ')).toBe(true);
    expect(isBlankNewDoc('# \n#######')).toBe(false);
    expect(isBlankNewDoc('##')).toBe(false);
    expect(isBlankNewDoc('# Plan')).toBe(false);
  });
});
