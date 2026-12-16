import { describe, expect, it } from 'vitest';
import { classify } from '@cache/core';
import { prefixLen, typedChunk, typedPlain, type Stale } from './docCaret';
import { pasteEdit } from './docPaste';

describe('typedPlain', () => {
  it('plain typing keeps the marker and does not move the caret', () => {
    const t = typedPlain(['## Sta'], 0, 'Stac', { start: 3, end: 3 });
    expect(t).toEqual({ lines: ['## Stac'], col: 7, moved: false });
  });
  it('typing a heading mark moves the text under the caret', () => {
    const t = typedPlain(['x'], 0, '## x', { start: 0, end: 0 });
    expect(t.lines).toEqual(['## x']);
    expect(t.moved).toBe(true);
    expect(t.col).toBe(3);
  });
  it('a line that becomes a table row is flagged', () => {
    const t = typedPlain(['| a | b |', '| - | - '], 1, '| - | - |', { start: 8, end: 8 });
    expect(t.moved).toBe(true);
  });
});

describe('pasteEdit', () => {
  it('splits pasted lines at the selection', () => {
    const e = pasteEdit(['ab'], 0, 0, 'ab', 'a1\n2b', { start: 1, end: 1 });
    expect(e.lines).toEqual(['a1', '2b']);
  });
  it('tabbed rows become a table', () => {
    const e = pasteEdit([''], 0, 0, '', 'a\tb\nc\td', { start: 0, end: 0 });
    expect(e.lines).toEqual(['| a | b |', '| --- | --- |', '| c | d |']);
  });
  it('without a known selection it splits the line at the break', () => {
    const e = pasteEdit(['- x'], 0, 2, 'x', 'x\ny', undefined);
    expect(e.lines).toEqual(['- x', 'y']);
  });
  it('a stale caret keeps the line: the input text is split as it is', () => {
    const e = pasteEdit(['abc'], 0, 0, 'abc', 'aX\nbc', { start: 0, end: 0 });
    expect(e.lines).toEqual(['aX', 'bc']);
  });
  it('a stale selection under a marker keeps the marker and the text', () => {
    const e = pasteEdit(['- abc'], 0, 2, 'abc', 'abc\r\nd', { start: 1, end: 2 });
    expect(e.lines).toEqual(['- abc', 'd']);
    expect(e.col).toBe(1);
  });
  it('a stale selection puts the caret after the paste, before the text that followed it', () => {
    const e = pasteEdit(['abcdef'], 0, 0, 'abcdef', 'abcX\nYdef', { start: 0, end: 0 });
    expect(e).toEqual({ lines: ['abcX', 'Ydef'], row: 1, col: 1 });
    expect(pasteEdit(['abc'], 0, 0, 'abc', 'aX\nbc', { start: 0, end: 0 }).col).toBe(0);
    // the pasted end matches the text in front: the caret still stays after the paste
    expect(pasteEdit(['abcdef'], 0, 0, 'abcdef', 'abcX\ncdef', { start: 0, end: 0 }).col).toBe(1);
  });
  it('drops the carriage return of a pasted line break', () => {
    const e = pasteEdit(['ab'], 0, 0, 'ab', 'a1\r\n2b', { start: 1, end: 1 });
    expect(e.lines).toEqual(['a1', '2b']);
  });
});

describe('typedChunk', () => {
  /** What the input holds after each event is the line without its marker, as the slow path sees it. */
  const slow = (start: string, typed: string): string => {
    let lines = [start];
    let stale: Stale | null = null;
    for (const ch of typed) {
      const p = prefixLen(classify(lines)[0]);
      const r = typedChunk(lines, 0, lines[0]!.slice(p) + ch, undefined, stale);
      lines = r.typed.lines;
      stale = r.stale;
    }
    return lines[0]!;
  };
  /** Every prefix of the text as its own event with no redraw in between: the native input ran ahead. */
  const fast = (start: string, typed: string): string => {
    let lines = [start];
    let stale: Stale | null = null;
    for (let i = 1; i <= typed.length; i++) {
      const native = start.slice(prefixLen(classify([start])[0])) + typed.slice(0, i);
      const r = typedChunk(lines, 0, native, undefined, stale);
      lines = r.typed.lines;
      stale = r.stale;
    }
    return lines[0]!;
  };
  const once = (typed: string): string =>
    typedChunk([''], 0, typed, { start: 0, end: 0 }, null).typed.lines[0]!;

  it.each([
    ['## Alpha', '## Alpha'],
    ['- a', '- a'],
    ['1. x', '1. x'],
    ['> q', '> q'],
    ['- [ ] t', '- [ ] t'],
  ])(
    '%s: one event, a stream ahead of the redraw and slow typing store the same line',
    (typed, line) => {
      expect(once(typed)).toBe(line);
      expect(fast('', typed)).toBe(line);
      expect(slow('', typed)).toBe(line);
    },
  );

  it('a stream into a bullet keeps its marker once and the text after it', () => {
    expect(fast('- ', 'a b')).toBe('- a b');
    expect(slow('- ', 'a b')).toBe('- a b');
  });

  it('a later event that does not carry on from the stale text is plain typing', () => {
    const a = typedChunk([''], 0, '## ', { start: 0, end: 0 }, null);
    const b = typedChunk(a.typed.lines, 0, 'x', { start: 0, end: 0 }, a.stale);
    expect(b.typed.lines).toEqual(['## x']);
    expect(b.stale).toBeNull();
  });

  it('an edit to the line in between breaks the chain', () => {
    const a = typedChunk([''], 0, '## ', { start: 0, end: 0 }, null);
    const b = typedChunk(['## y'], 0, '## yz', { start: 1, end: 1 }, a.stale);
    expect(b.typed.lines).toEqual(['## ## yz']);
  });
});
