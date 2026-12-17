import { describe, expect, it } from 'vitest';
import { backspace } from '@cache/core';
import { createCaretAsk } from './caretAsk';

describe('the caret asked of an input just given it', () => {
  it('ignores where native put the caret on focus until the asked caret lands', () => {
    const t = 0;
    const caret = createCaretAsk(() => t);
    expect(caret.real(0, 0)).toBe(true);
    caret.ask(5);
    expect(caret.real(0, 0)).toBe(false);
    expect(caret.real(5, 5)).toBe(true);
    expect(caret.real(0, 0)).toBe(true);
  });

  it('trusts native again after a while or once something is typed', () => {
    let t = 0;
    const caret = createCaretAsk(() => t);
    caret.ask(5);
    t = 500;
    expect(caret.real(0, 0)).toBe(true);
    caret.ask(5);
    caret.typed();
    expect(caret.real(1, 1)).toBe(true);
  });
});

describe('Backspace at the start of the line under a heading', () => {
  it('joins into the heading text and keeps the heading', () => {
    expect(backspace(['# Title', 'Alpha'], 1)).toEqual({ lines: ['# TitleAlpha'], row: 0, col: 7 });
  });

  it('a stale caret report from the joined line cannot drop its marker', () => {
    const caret = createCaretAsk(() => 0);
    // the joined line's input is asked for its caret after `Title`
    caret.ask(5);
    // native first says 0: read as the caret, a next Backspace would strip `# `
    expect(caret.real(0, 0)).toBe(false);
  });
});
