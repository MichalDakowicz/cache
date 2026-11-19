import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatKey, formatMarker, tabLine, toggleMarker } from './docFormat';
import type { Edit } from './docEdit';
import { classify } from './docLines';

const mark = (text: string, start: number, end: number, m: string) => {
  const o = toggleMarker(text, start, end, m);
  return `${o.text.slice(0, o.start)}[${o.text.slice(o.start, o.end)}]${o.text.slice(o.end)}`;
};
type Mods = Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', boolean>>;
const key = (k: string, o: Mods = {}, mac = false) =>
  formatMarker({ key: k, ctrlKey: !mac, metaKey: mac, altKey: false, shiftKey: false, ...o }, mac);

describe('formatMarker', () => {
  it('maps the shortcuts and ignores the rest', () => {
    expect([key('b'), key('i'), key('e'), key('x', { shiftKey: true })]).toEqual(['**', '*', '`', '~~']);
    expect(key('B')).toBe('**');
    expect(key('x')).toBeNull();
    expect(key('b', { shiftKey: true })).toBeNull();
    expect(key('b', { altKey: true })).toBeNull();
    expect(key('k')).toBeNull();
    expect(key('b', { ctrlKey: false })).toBeNull();
  });
  it('takes Cmd on a Mac and Ctrl elsewhere, never the other one', () => {
    expect(key('b', {}, true)).toBe('**');
    expect(key('b', { ctrlKey: true, metaKey: false }, true)).toBeNull();
    expect(key('b', { metaKey: true, ctrlKey: false })).toBeNull();
  });
});

describe('toggleMarker', () => {
  it('wraps a selection and keeps it selected', () => {
    expect(mark('a word here', 2, 6, '**')).toBe('a **[word]** here');
  });
  it('unwraps markers just outside the selection', () => {
    expect(mark('a **word** here', 4, 8, '**')).toBe('a [word] here');
  });
  it('unwraps markers inside the selection', () => {
    expect(mark('a **word** here', 2, 10, '**')).toBe('a [word] here');
  });
  it('inserts a pair at the caret', () => {
    expect(mark('ab', 1, 1, '`')).toBe('a`[]`b');
  });
  it('removes an empty pair at the caret', () => {
    expect(mark('a****b', 3, 3, '**')).toBe('a[]b');
    expect(mark('a~~~~b', 3, 3, '~~')).toBe('a[]b');
  });
  it('keeps bold and italic apart', () => {
    expect(mark('**x**', 2, 3, '*')).toBe('***[x]***');
    expect(mark('***x***', 3, 4, '*')).toBe('**[x]**');
    expect(mark('***x***', 3, 4, '**')).toBe('*[x]*');
    expect(mark('*x*', 1, 2, '**')).toBe('***[x]***');
    expect(mark('**x**', 0, 5, '*')).toBe('*[**x**]*');
  });
  it('wraps next to unrelated markers mid-word', () => {
    expect(mark('foo*bar', 4, 7, '*')).toBe('foo**[bar]*');
    expect(mark('foo*bar*baz', 4, 7, '*')).toBe('foo[bar]baz');
  });
  it('handles Polish characters', () => {
    expect(mark('zażółć gęślą', 7, 12, '*')).toBe('zażółć *[gęślą]*');
    expect(mark('zażółć *gęślą*', 8, 13, '*')).toBe('zażółć [gęślą]');
  });
  it('merges mixed runs into one wrap, and a second press unwraps it', () => {
    expect(mark('**a** b **c**', 0, 13, '**')).toBe('**[a b c]**');
    expect(mark('**a b c**', 2, 7, '**')).toBe('[a b c]');
    expect(mark('`a` and `b`', 0, 11, '`')).toBe('`[a and b]`');
    expect(mark('*a* b *c*', 0, 9, '*')).toBe('*[a b c]*');
    expect(mark('~~a~~ b ~~c~~', 0, 13, '~~')).toBe('~~[a b c]~~');
  });
  it('leaves other markers alone when merging', () => {
    expect(mark('**a** *b*', 0, 9, '*')).toBe('*[**a** b]*');
    expect(mark('**x *y* z**', 0, 11, '**')).toBe('[x *y* z]');
  });
  it('strips only real markers when merging', () => {
    expect(mark('2 * 3 * 4', 0, 9, '*')).toBe('*[2 * 3 * 4]*');
    expect(mark('a*b', 0, 3, '*')).toBe('*[a*b]*');
    expect(mark('$5 ** 2', 0, 7, '**')).toBe('**[$5 ** 2]**');
    expect(mark('`a**b` and **c**', 0, 16, '**')).toBe('**[`a**b` and c]**');
    expect(mark('https://a.com/*x* and *y*', 0, 25, '*')).toBe('*[https://a.com/*x* and y]*');
    expect(mark('`a` and ``b``', 0, 13, '`')).toBe('`[a and b]`');
    expect(mark('~~a~~ ~b~', 0, 9, '~~')).toBe('~~[a ~b~]~~');
  });
  it('splits the token around a selection inside it', () => {
    expect(mark('**a b c**', 4, 5, '**')).toBe('**a** [b] **c**');
    expect(mark('**a b**', 2, 3, '**')).toBe('[a] **b**');
    expect(mark('**a b**', 4, 5, '**')).toBe('**a** [b]');
    expect(mark('*a b c*', 3, 4, '*')).toBe('*a* [b] *c*');
    expect(mark('~~a b c~~', 4, 5, '~~')).toBe('~~a~~ [b] ~~c~~');
    expect(mark('**a *b* c**', 5, 6, '**')).toBe('**a** *[b]* **c**');
    expect(mark('*a **b** c*', 5, 6, '*')).toBe('*a* **[b]** *c*');
  });
  it('does not hold plain text with the token it splits', () => {
    expect(mark('**x y *i* z**', 4, 5, '**')).toBe('**x** [y] **' + '*i* z**');
    expect(mark('**one two #tag three**', 6, 9, '**')).toBe('**one** [two] **#tag three**');
  });
  it('keeps spaces at the selection edges outside the markers', () => {
    expect(mark('a word b', 2, 7, '**')).toBe('a **[word]** b');
    expect(mark('a  b', 1, 2, '**')).toBe('a **[]** b');
  });
});

describe('tabLine', () => {
  const run = (lines: string[], row: number, start: number, end: number, shift = false) => {
    let edit: Edit | null = null;
    let taken = false;
    tabLine({ shiftKey: shift, preventDefault: () => (taken = true) }, lines, row, classify(lines)[row], start, end, (x) => (edit = x));
    return { taken, edit: edit as Edit | null };
  };
  it('inserts a tab at the caret and over a selection', () => {
    expect(run(['hello'], 0, 2, 2).edit).toEqual({ lines: ['he\tllo'], row: 0, col: 3 });
    expect(run(['hello'], 0, 1, 4).edit).toEqual({ lines: ['	hello'], row: 0, col: 2 });
    expect(run(['# Title'], 0, 7, 7)?.edit?.lines).toEqual(['# Title\t']);
    expect(run([''], 0, 0, 0)?.edit?.lines).toEqual(['\t']);
  });
  it('removes the tab before the caret, else the leading one', () => {
    expect(run(['a\tb'], 0, 2, 2, true)?.edit).toEqual({ lines: ['ab'], row: 0, col: 1 });
    expect(run(['\tabc'], 0, 3, 3, true)?.edit).toEqual({ lines: ['abc'], row: 0, col: 2 });
  });
  it('does nothing, but claims the key, without a tab to remove', () => {
    expect(run(['abc'], 0, 1, 1, true)).toEqual({ taken: true, edit: null });
  });
  it('leaves lists, code and tables alone', () => {
    expect(run(['- a'], 0, 3, 3).taken).toBe(false);
    expect(run(['```', 'x', '```'], 1, 1, 1).taken).toBe(false);
    expect(run(['| a | b |', '| - | - |', '| 1 | 2 |'], 2, 2, 2).taken).toBe(false);
  });
  it('a leading tab does not change how the line reads', () => {
    expect(classify(['\ttext', '\t# not a heading', '\t', '\t- item', '\t1. one']).map((i) => i.kind)).toEqual([
      'p',
      'p',
      'blank',
      'ul',
      'ol',
    ]);
  });
});

describe('formatKey', () => {
  const root = { contains: (n: unknown) => n !== null } as unknown as HTMLElement;
  const inside = (yes: boolean) =>
    vi.stubGlobal('getSelection', () => ({ anchorNode: yes ? {} : null, focusNode: yes ? {} : null }));
  afterEach(() => vi.unstubAllGlobals());
  const press = (lines: string[], row: number, cell: number, start: number, end: number, table = -1) => {
    let prevented = false;
    const out = formatKey(
      { key: 'b', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, preventDefault: () => (prevented = true) },
      {
        el: { current: root },
        lines: { current: lines },
        active: { current: row },
        cell: { current: cell },
        sel: { current: table },
        start,
        end,
        info: (r) => classify(lines)[r],
      },
    );
    return { out, prevented };
  };
  it('wraps the selection and keeps it selected', () => {
    inside(true);
    const { out, prevented } = press(['a word b'], 0, -1, 2, 6);
    expect(prevented).toBe(true);
    expect(out).toEqual({ edit: { lines: ['a **word** b'], row: 0, col: 4 }, len: 4 });
  });
  it('is not a shortcut for other keys', () => {
    expect(formatKey({ key: 'k', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, preventDefault() {} }, {} as never)).toBeNull();
  });
  it('does nothing when the selection leaves the line, a table is selected, or the line is code', () => {
    inside(false);
    expect(press(['abc'], 0, -1, 0, 3).out).toEqual({ edit: null, len: 0 });
    inside(true);
    expect(press(['abc'], 0, -1, 0, 3, 0).out?.edit).toBeNull();
    expect(press(['```', 'abc', '```'], 1, -1, 0, 3).out?.edit).toBeNull();
    expect(press(['```', 'abc', '```'], 0, -1, 0, 3).out?.edit).toBeNull();
  });
  it('refuses an empty pair that would change the block', () => {
    inside(true);
    const x = (lines: string[], col: number) => {
      const out = formatKey(
        { key: 'x', ctrlKey: true, metaKey: false, altKey: false, shiftKey: true, preventDefault() {} },
        { el: { current: root }, lines: { current: lines }, active: { current: 0 }, cell: { current: -1 }, sel: { current: -1 }, start: col, end: col, info: (r) => classify(lines)[r] },
      );
      return out?.edit;
    };
    expect(x([''], 0)).toBeNull();
    expect(press([''], 0, -1, 0, 0).out?.edit).toBeNull();
    expect(press(['* '], 0, -1, 2, 2).out?.edit).toBeNull();
    expect(press(['text'], 0, -1, 4, 4).out?.edit?.lines).toEqual(['text****']);
  });
  it('does nothing inside a code span', () => {
    inside(true);
    expect(press(['a `code here` b'], 0, -1, 5, 9).out?.edit).toBeNull();
    expect(press(['a `code` b'], 0, -1, 4, 4).out?.edit).toBeNull();
    expect(press(['a `code` b'], 0, -1, 0, 1).out?.edit?.lines).toEqual(['**a** `code` b']);
  });
  it('unwraps a code span selected by its text, but no other marker works there', () => {
    inside(true);
    const code = (start: number, end: number) =>
      formatKey(
        { key: 'e', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, preventDefault() {} },
        { el: { current: root }, lines: { current: ['x `ab` y'] }, active: { current: 0 }, cell: { current: -1 }, sel: { current: -1 }, start, end, info: () => classify(['x `ab` y'])[0] },
      );
    expect(code(3, 5)?.edit?.lines).toEqual(['x ab y']);
    expect(code(2, 6)?.edit?.lines).toEqual(['x ab y']);
    expect(code(3, 4)?.edit).toBeNull();
    expect(press(['x `ab` y'], 0, -1, 3, 5).out?.edit).toBeNull();
  });
  it('stays after the block marker', () => {
    inside(true);
    expect(press(['# Title'], 0, -1, 0, 7).out?.edit?.lines).toEqual(['# **Title**']);
    expect(press(['# Title'], 0, -1, 0, 0).out?.edit?.lines).toEqual(['# ****Title']);
  });
  it('works inside one table cell and never across a pipe', () => {
    inside(true);
    const lines = ['| a | b |', '| - | - |', '| one | two |'];
    const out = press(lines, 2, 1, 0, 3).out;
    expect(out?.edit?.lines[2]).toBe('| one | **two** |');
    expect(out?.len).toBe(3);
  });
});
