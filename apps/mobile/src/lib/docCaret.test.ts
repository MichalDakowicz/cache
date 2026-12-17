import { describe, expect, it } from 'vitest';
import { backspace, classify, enter } from '@cache/core';
import { docBase, prefixLen, typedPlain, type DocBehind } from './docCaret';
import { pasteEdit } from './docPaste';
import { BEHIND_MS } from './nativeText';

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

type Change = (held: string) => string;
const at =
  (i: number, s: string): Change =>
  (h) =>
    h.slice(0, i) + s + h.slice(i);
const end =
  (s: string): Change =>
  (h) =>
    h + s;

/**
 * A line's input as the doc editor sees it: each change edits what the native input holds. With
 * `ahead` the keyboard beats our redraw, so the input keeps its own text for the next change.
 */
function docInput(line: string) {
  let lines = [line];
  let behind: DocBehind | null = null;
  let now = 0;
  const drawn = () => lines[0]!.slice(prefixLen(classify(lines)[0]));
  let held = drawn();
  return {
    lines: () => lines,
    /** Gives the caret as a column of the line, when the change was typed (not pasted). */
    change(change: Change, ahead = false, sel?: { start: number; end: number }) {
      let col: number | undefined;
      const text = change(held);
      const base = docBase(lines, 0, text, behind, (now += 30));
      if (/\n/.test(text)) {
        lines = pasteEdit(lines, 0, base.from, base.before, text, undefined).lines;
        behind = null;
      } else {
        const t = typedPlain(lines, 0, text, sel, base);
        lines = t.lines;
        col = t.col;
        behind = t.moved ? { row: 0, from: base.from, line: lines[0]!, raw: text, at: now } : null;
      }
      held = ahead ? text : drawn();
      return col;
    },
    slow(text: string, from = held.length) {
      let i = from;
      for (const ch of text) {
        const before = drawn();
        this.change(at(i, ch));
        i = i + 1 - (before.length + 1 - drawn().length);
      }
    },
    wait() {
      now += BEHIND_MS + 1;
      held = drawn();
    },
    commit(next: string[]) {
      lines = next;
      behind = null;
      held = drawn();
    },
  };
}

const MARKS = ['## Alpha', '- a', '1. x', '> q', '- [ ] t'];

describe('a doc line takes any change event as typing it slowly would', () => {
  it.each(MARKS)('%s: one event into an empty line', (typed) => {
    const once = docInput('');
    once.change(() => typed);
    const slow = docInput('');
    slow.slow(typed);
    expect(once.lines()).toEqual([typed]);
    expect(slow.lines()).toEqual([typed]);
  });

  it.each(MARKS)('%s: one event at the start of a line with text', (typed) => {
    const once = docInput('Tail');
    once.change(at(0, typed));
    const slow = docInput('Tail');
    slow.slow(typed, 0);
    expect(once.lines()).toEqual([`${typed}Tail`]);
    expect(slow.lines()).toEqual([`${typed}Tail`]);
  });

  it('a key that beats the redraw of a mark is typed once, after the mark', () => {
    const d = docInput('Tail');
    d.change(at(0, '## '), true);
    d.change(at(3, 'a'), true);
    d.change(at(4, 'b'));
    expect(d.lines()).toEqual(['## abTail']);
  });

  it('autocorrect and Backspace in the raw text edit it as it stands', () => {
    const d = docInput('');
    d.change(() => '## teh', true);
    d.change((h) => h.replace('teh', 'the'));
    expect(d.lines()).toEqual(['## the']);
    const back = docInput('');
    back.change(() => '## a', true);
    back.change((h) => h.slice(0, 2) + h.slice(3));
    expect(back.lines()).toEqual(['##a']);
  });

  it('a multiline paste over the raw text keeps the mark once', () => {
    const d = docInput('');
    d.change(() => '- ', true);
    d.change(end('Alpha\nBeta'));
    expect(d.lines()).toEqual(['- Alpha', 'Beta']);
  });

  it('a mark pasted into a heading once the redraw landed stays literal', () => {
    const d = docInput('');
    d.change(() => '## ');
    d.wait();
    d.change(() => '## x');
    expect(d.lines()).toEqual(['## ## x']);
    const typedAgain = docInput('');
    typedAgain.change(() => '## ');
    typedAgain.change(() => '## ');
    expect(typedAgain.lines()).toEqual(['## ## ']);
  });

  it('Backspace drops a typed mark, then a pasted one is taken', () => {
    const d = docInput('');
    d.slow('## ');
    d.commit(backspace(d.lines(), 0)!.lines);
    expect(d.lines()).toEqual(['']);
    d.change(() => '## Alpha');
    expect(d.lines()).toEqual(['## Alpha']);
  });

  it('slow typing and Enter continue a list', () => {
    const d = docInput('');
    d.slow('- a b');
    expect(d.lines()).toEqual(['- a b']);
    expect(enter(d.lines(), 0, 5).lines).toEqual(['- a b', '- ']);
  });

  it('a burst after a taken mark keeps its order, whatever caret the editor asked for', () => {
    // adb's `input text '# Low'`: every key beats the redraw, and the editor's selection is the
    // caret it asked of the drawn text (0 in the empty heading), not the raw input's
    const d = docInput('');
    d.change(() => '#', true, { start: 0, end: 0 });
    d.change(end(' '), true, { start: 1, end: 1 });
    expect(d.change(end('L'), true, { start: 0, end: 0 })).toBe(3);
    d.change(end('o'), true, { start: 1, end: 1 });
    expect(d.change(end('w'), false, { start: 2, end: 2 })).toBe(5);
    expect(d.lines()).toEqual(['# Low']);
  });

  it('on the raw text the caret follows what came', () => {
    const d = docInput('');
    d.change(() => '## ', true);
    expect(d.change(at(3, 'a'), true, { start: 3, end: 3 })).toBe(4);
    expect(d.lines()).toEqual(['## a']);
  });
});

describe('a one-shot heading, then Enter', () => {
  it('puts the caret after the text, so Enter opens an empty line below', () => {
    for (const sel of [undefined, { start: 0, end: 0 }, { start: 8, end: 8 }]) {
      const d = docInput('');
      const col = d.change(() => '## Alpha', false, sel)!;
      d.wait();
      const lines = d.lines();
      expect(lines).toEqual(['## Alpha']);
      expect(col - prefixLen(classify(lines)[0])).toBe('Alpha'.length);
      expect(enter(lines, 0, col).lines).toEqual(['## Alpha', '']);
    }
  });
});
