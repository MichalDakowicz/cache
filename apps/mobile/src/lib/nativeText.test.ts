import { describe, expect, it } from 'vitest';
import { bodyBlocks as B } from '@cache/core';
import { BEHIND_MS, editSpan, onRaw } from './nativeText';
import { typedNative, type RowBehind } from './rowsEdit';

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
 * A note row's input as the editor sees it: each change edits what the native input holds. With
 * `ahead` the keyboard beats our redraw, so the input keeps its own text for the next change.
 */
function noteInput(body: string) {
  let n = 100;
  let rows = B.parseRows(body, () => ++n - 100);
  let behind: RowBehind | null = null;
  let now = 0;
  const row = () => rows.find((r) => r.id === 1)!;
  let held = row().text;
  let caret = held.length;
  return {
    row,
    rows: () => rows,
    held: () => held,
    change(change: Change, ahead = false, sel?: { start: number; end: number }) {
      const text = change(held);
      const r = typedNative(rows, 1, text, () => ++n, behind, (now += 30), sel);
      rows = r.edit.rows;
      behind = r.behind;
      caret = r.edit.focus?.offset ?? text.length - (held.length - caret);
      held = ahead ? text : row().text;
      return r.edit;
    },
    /** One key at a time at the caret, each redraw landing before the next. */
    slow(text: string) {
      for (const ch of text) this.change(at(caret, ch));
    },
    caretAt(i: number) {
      caret = i;
    },
    wait() {
      now += BEHIND_MS + 1;
      held = row().text;
    },
    /** A structural edit (Enter, Backspace at the start) forgets what the input held. */
    commit(edit: B.Edit | null) {
      if (edit) rows = edit.rows;
      behind = null;
      held = row().text;
    },
  };
}

const kind = (r: B.Row) => ({ check: r.check, bullet: r.bullet, ordered: r.ordered, text: r.text });
const MARKS = ['## Alpha', '- a', '1. x', '> q', '- [ ] t'];

describe('editSpan and onRaw', () => {
  it('finds what changed and how much', () => {
    expect(editSpan('Tail', '- aTail')).toEqual({ from: 0, to: 3, cost: 3 });
    expect(editSpan('teh', 'the')).toEqual({ from: 1, to: 3, cost: 4 });
  });
  it('reads an edit as made on the raw text only while the input may hold it', () => {
    const behind = { raw: '## Tail', at: 0 };
    expect(onRaw('Tail', '## aTail', behind, 10)).toBe(true);
    expect(onRaw('Tail', 'aTail', behind, 10)).toBe(false);
    expect(onRaw('Tail', '## Tail', behind, 10)).toBe(false);
    expect(onRaw('Tail', '## aTail', behind, BEHIND_MS + 1)).toBe(false);
  });
});

describe('a note row takes any change event as typing it slowly would', () => {
  it.each(MARKS)('%s: one event into an empty row', (typed) => {
    const once = noteInput('');
    once.change(() => typed);
    const slow = noteInput('');
    slow.slow(typed);
    expect(kind(once.row())).toEqual(kind(slow.row()));
  });

  it.each(MARKS)('%s: one event at the start of a row with text', (typed) => {
    const once = noteInput('Tail');
    once.change(at(0, typed));
    const slow = noteInput('Tail');
    slow.caretAt(0);
    slow.slow(typed);
    expect(kind(once.row())).toEqual(kind(slow.row()));
  });

  it('the live row is the item, not only after reopening', () => {
    const box = noteInput('');
    box.change(() => '- [ ] t');
    expect(kind(box.row())).toEqual({ check: true, bullet: false, ordered: null, text: 't' });
    const dot = noteInput('Tail');
    dot.change(at(0, '- Alpha'));
    expect(kind(dot.row())).toMatchObject({ bullet: true, text: 'AlphaTail' });
  });

  it('a key that beats the redraw of a mark is typed once, after the mark', () => {
    const n = noteInput('Tail');
    n.change(at(0, '- '), true);
    n.change(at(2, 'a'), true);
    n.change(at(3, 'b'));
    expect(kind(n.row())).toMatchObject({ bullet: true, text: 'abTail' });
  });

  it('autocorrect replacing a word keeps the mark once, on the raw text or the drawn one', () => {
    const ahead = noteInput('');
    ahead.change(() => '- teh', true);
    ahead.change((h) => h.replace('teh', 'the'));
    expect(kind(ahead.row())).toMatchObject({ bullet: true, text: 'the' });
    const drawn = noteInput('');
    drawn.change(() => '- teh');
    drawn.change((h) => h.replace('teh', 'the'));
    expect(kind(drawn.row())).toMatchObject({ bullet: true, text: 'the' });
  });

  it('Backspace after a typed mark, then a paste of a mark, makes the item', () => {
    const n = noteInput('');
    n.slow('- ');
    n.commit(B.backspaceAtStart(n.rows(), 1));
    expect(kind(n.row())).toMatchObject({ bullet: false, text: '' });
    n.change(() => '- Alpha');
    expect(kind(n.row())).toMatchObject({ bullet: true, text: 'Alpha' });
  });

  it('a pasted mark leaves the caret after the paste, where the next key goes', () => {
    const n = noteInput('');
    expect(n.change(() => '- Alpha').focus).toEqual({ id: 1, offset: 5 });
    n.change(at(5, '!'));
    expect(n.row().text).toBe('Alpha!');
    n.commit(B.splitRow(n.rows(), 1, 6, 6, () => 9));
    expect(n.rows().map(kind)).toEqual([
      { check: false, bullet: true, ordered: null, text: 'Alpha!' },
      { check: false, bullet: true, ordered: null, text: '' },
    ]);
  });

  it('Enter after a pasted box continues the checklist', () => {
    const n = noteInput('');
    n.change(() => '- [ ] t');
    n.commit(B.splitRow(n.rows(), 1, 1, 1, () => 9));
    expect(n.rows()[1]).toMatchObject({ check: true, bullet: false, text: '' });
  });

  it('slow typing: a mark makes the item, Enter continues it, Enter on an empty one ends it', () => {
    const n = noteInput('');
    n.slow('- a b');
    expect(kind(n.row())).toMatchObject({ bullet: true, text: 'a b' });
    const next = B.splitRow(n.rows(), 1, 3, 3, () => 9);
    expect(next.rows[1]).toMatchObject({ bullet: true, text: '' });
    const out = B.splitRow(next.rows, 9, 0, 0, () => 10);
    expect(out.rows[1]).toMatchObject({ bullet: false, text: '' });
  });

  it('a quick key right after a typed mark goes into the new item', () => {
    for (const ch of ['-', ' ']) {
      const n = noteInput('');
      n.slow(`- ${ch}`);
      expect(kind(n.row())).toMatchObject({ bullet: true, text: ch });
    }
  });

  it.each([
    ['- ', { check: false, bullet: true }],
    ['[ ] ', { check: true, bullet: false }],
  ])('a multiline paste before the redraw of %j keeps the item kind on every row', (mark, k) => {
    const n = noteInput('');
    n.change(() => mark, true);
    n.change(end('Alpha\nBeta'));
    expect(n.rows().map(kind)).toEqual([
      { ...k, ordered: null, text: 'Alpha' },
      { ...k, ordered: null, text: 'Beta' },
    ]);
  });

  it('a mark typed before text that starts with a space is taken, from the reported caret', () => {
    const n = noteInput(' world');
    n.change(at(0, '-'), false, { start: 0, end: 0 });
    expect(kind(n.row())).toMatchObject({ bullet: false, text: '- world' });
    n.change(at(1, ' '), false, { start: 1, end: 1 });
    expect(kind(n.row())).toMatchObject({ bullet: true, text: ' world' });
  });

  it('on the raw text the caret comes from the edit, whatever selection was reported', () => {
    const n = noteInput('Tail');
    n.change(at(0, '- '), true, { start: 0, end: 0 });
    const edit = n.change(at(2, 'a'), true, { start: 0, end: 0 });
    expect(kind(n.row())).toMatchObject({ bullet: true, text: 'aTail' });
    expect(edit.focus).toEqual({ id: 1, offset: 1 });
  });
});
