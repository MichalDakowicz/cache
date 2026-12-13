import { describe, expect, it } from 'vitest';
import { typedPlain } from './docCaret';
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
});
