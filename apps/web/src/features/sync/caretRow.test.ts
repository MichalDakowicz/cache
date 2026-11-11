import { describe, expect, it } from 'vitest';
import { caretRow } from './caretRow';

const lines = (s: string) => s.split('\n');

describe('caretRow', () => {
  it('shifts down for lines inserted above and up for lines removed above', () => {
    expect(caretRow(lines('a\nb\nc'), lines('x\ny\na\nb\nc'), 2)).toBe(4);
    expect(caretRow(lines('a\nb\nc\nd'), lines('c\nd'), 3)).toBe(1);
  });

  it('keeps the row for a change below it', () => {
    expect(caretRow(lines('a\nb\nc'), lines('a\nb\nc\nd\ne'), 1)).toBe(1);
  });

  it('keeps its place inside a rewritten block, clamped to the new block', () => {
    expect(caretRow(lines('a\nb\nc\nd'), lines('a\nB\nC\nd'), 2)).toBe(2);
    expect(caretRow(lines('a\nb\nc\nd'), lines('a\nZ\nd'), 2)).toBe(1);
  });

  it('lands on the next line when its own line was removed, and stays inside the text', () => {
    expect(caretRow(lines('a\nb\nc'), lines('a\nc'), 1)).toBe(1);
    expect(caretRow(lines('a\nb\nc'), lines('a'), 2)).toBe(0);
  });

  it('is not moved by an insertion right at its line', () => {
    expect(caretRow(lines('a\nb'), lines('a\nnew\nb'), 1)).toBe(2);
  });
});
