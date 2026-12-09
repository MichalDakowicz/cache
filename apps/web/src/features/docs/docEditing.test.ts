import { describe, expect, it } from 'vitest';
import { backspace, enter, forwardDelete, pasteLines, shiftItem, toggleTask } from './docEdit';
import { History } from './docHistory';
import { classify, codeEdges, continuation } from './docLines';
import { inlineTokens, syntaxRanges } from './mdInline';
import { mergeDocs } from './mergeDocs';
import { badgeLabel, editedShort, topLine } from './docLabels';
import { matchesDocFilter } from './docFilters';
import { type Doc, type Note, NO_FILTER } from '@cache/core';

const kinds = (lines: string[]) => classify(lines).map((i) => i.kind);

describe('classify', () => {
  it('reads block kinds', () => {
    expect(kinds(['# T', '', 'text', '- a', '1. b', '- [x] c', '> q', '---'])).toEqual([
      'h',
      'blank',
      'p',
      'ul',
      'ol',
      'task',
      'quote',
      'hr',
    ]);
  });
  it('keeps code out of markdown, closed or not', () => {
    const info = classify(['```ts', '# not', '```', '# yes', '~~~', '- open']);
    expect(info.map((i) => i.kind)).toEqual(['fence', 'code', 'fence', 'h', 'fence', 'code']);
    expect(info[0]).toMatchObject({ closed: true, block: 0 });
    expect(info[4]).toMatchObject({ closed: false, block: 4 });
  });
  it('knows markers, levels and done', () => {
    const [h, task] = classify(['## Stack', '  - [x] two']);
    expect(h).toMatchObject({ level: 2, marker: 3 });
    expect(task).toMatchObject({ level: 1, done: true, marker: 8 });
  });
  it('marks the visible edges of code blocks', () => {
    const lines = ['```', 'a', 'b', '```'];
    const info = classify(lines);
    expect(codeEdges(info, -1)).toEqual(['', 'first', 'last', '']);
    expect(codeEdges(info, 0)).toEqual(['first', '', '', 'last']);
  });
  it('continues lists', () => {
    const next = (t: string) => continuation(t, classify([t])[0]!);
    expect([next('- a'), next('  3. b'), next('* [x] c'), next('> q'), next('p')]).toEqual([
      '- ',
      '  4. ',
      '* [ ] ',
      '> ',
      null,
    ]);
  });
});

describe('enter', () => {
  it('continues a list and ends it on an empty item', () => {
    expect(enter(['- a'], 0, 3)).toEqual({ lines: ['- a', '- '], row: 1, col: 2 });
    expect(enter(['- a', '- '], 1, 2)).toEqual({ lines: ['- a', ''], row: 1, col: 0 });
    expect(enter(['- a', '  - '], 1, 4).lines[1]).toBe('- ');
  });
  it('adds one line after a paragraph and splits mid-line', () => {
    expect(enter(['hello'], 0, 5)).toEqual({ lines: ['hello', ''], row: 1, col: 0 });
    expect(enter(['ab'], 0, 1)).toEqual({ lines: ['a', 'b'], row: 1, col: 0 });
  });
  it('splits a heading without spacing', () => {
    expect(enter(['## Hi'], 0, 5)).toEqual({ lines: ['## Hi', ''], row: 1, col: 0 });
  });
  it('closes an open fence and keeps code indent', () => {
    expect(enter(['```ts'], 0, 5)).toEqual({ lines: ['```ts', '', '```'], row: 1, col: 0 });
    expect(enter(['```', 'x', '```'], 0, 3).lines).toEqual(['```', '', 'x', '```']);
    expect(enter(['```', '  a', '```'], 1, 3)).toEqual({
      lines: ['```', '  a', '  ', '```'],
      row: 2,
      col: 2,
    });
  });
});

describe('backspace, delete, tab, paste', () => {
  it('drops the marker, then joins the line above', () => {
    expect(backspace(['- a'], 0)).toEqual({ lines: ['a'], row: 0, col: 0 });
    expect(backspace(['a', 'b'], 1)).toEqual({ lines: ['ab'], row: 0, col: 1 });
    expect(backspace(['a', '', 'b'], 2)).toEqual({ lines: ['a', 'b'], row: 1, col: 0 });
    expect(backspace(['hello', ''], 1)).toEqual({ lines: ['hello'], row: 0, col: 5 });
    expect(backspace(['a'], 0)).toBeNull();
  });
  it('joins the next line on delete at the end', () => {
    expect(forwardDelete(['a', 'b'], 0)).toEqual({ lines: ['ab'], row: 0, col: 1 });
    expect(forwardDelete(['a'], 0)).toBeNull();
  });
  it('indents list items only', () => {
    expect(shiftItem(['- a'], 0, 3, false)).toEqual({ lines: ['  - a'], row: 0, col: 5 });
    expect(shiftItem(['  - a'], 0, 5, true)?.lines).toEqual(['- a']);
    expect(shiftItem(['text'], 0, 0, false)).toBeNull();
  });
  it('pastes several lines at the caret', () => {
    expect(pasteLines(['abcd'], 0, 1, 3, 'X\nY\nZ')).toEqual({
      lines: ['aX', 'Y', 'Zd'],
      row: 2,
      col: 1,
    });
  });
  it('toggles a task', () => {
    expect(toggleTask(['- [ ] a'], 0)).toEqual(['- [x] a']);
    expect(toggleTask(['- [X] a'], 0)).toEqual(['- [ ] a']);
  });
});

describe('History', () => {
  const snap = (t: string) => ({ lines: [t], row: 0, col: 0 });
  it('groups typing in a burst, not structure', () => {
    const h = new History();
    h.record(snap('a'), true, 1000);
    h.record(snap('ab'), true, 1200);
    h.record(snap('abc'), false, 1300);
    expect(h.undo(snap('abcd'))).toEqual(snap('abc'));
    expect(h.undo(snap('abc'))).toEqual(snap('a'));
    expect(h.undo(snap('a'))).toBeNull();
    expect(h.redo(snap('a'))).toEqual(snap('abc'));
  });
});

describe('inline', () => {
  it('splits a line and keeps where text sits', () => {
    const t = inlineTokens('a **b** `c` [[Nas]] [x](http://y.z) #tag');
    expect(t.map((x) => [x.type, x.text])).toEqual([
      ['text', 'a '],
      ['bold', 'b'],
      ['text', ' '],
      ['code', 'c'],
      ['text', ' '],
      ['wiki', 'Nas'],
      ['text', ' '],
      ['link', 'x'],
      ['text', ' '],
      ['tag', '#tag'],
    ]);
    expect(t[1]).toMatchObject({ at: 4, open: [2, 4], close: [5, 7] });
    expect(t[5]?.target).toBe('Nas');
  });
  it('starts after the block marker', () => {
    expect(inlineTokens('## **x**', 3).map((x) => x.text)).toEqual(['x']);
  });
  it('lists the faint syntax', () => {
    expect(syntaxRanges('## a *b*', 3)).toEqual([
      [0, 3],
      [5, 6],
      [7, 8],
    ]);
  });
});

describe('labels and cards', () => {
  const NOW = new Date('2026-11-09T12:00:00Z').getTime();
  const ago = (ms: number) => new Date(NOW - ms).toISOString();
  it('says when it was edited', () => {
    expect([ago(0), ago(3_600_000), ago(3 * 86_400_000)].map((t) => editedShort(t, NOW))).toEqual([
      'edited just now',
      'edited 1h ago',
      'edited 3d ago',
    ]);
  });
  it('writes the badge and the top line', () => {
    const body = `# T\n${'word '.repeat(1283)}`;
    expect(badgeLabel(body)).toBe('Doc · 1,284 words');
    expect(topLine(['homelab'], ago(0), body, NOW)).toBe(
      '#homelab · edited just now · 1,284 words · 6 min read',
    );
  });
  const doc = (over: Partial<Doc>): Doc => ({
    id: 'd',
    title: '',
    body: '',
    tags: [],
    fromNoteId: null,
    aiExcluded: false,
    trashedAt: null,
    updatedAt: ago(0),
    createdAt: ago(0),
    ...over,
  });
  it('filters docs like notes', () => {
    const d = doc({ tags: ['a'], body: 'see https://x.dev' });
    expect(matchesDocFilter(d, { kind: 'docs', tag: null }, NOW)).toBe(true);
    expect(matchesDocFilter(d, { kind: 'lists', tag: null }, NOW)).toBe(false);
    expect(matchesDocFilter(d, { kind: 'links', tag: null }, NOW)).toBe(true);
    expect(matchesDocFilter(d, { kind: 'all', tag: 'b' }, NOW)).toBe(false);
    expect(matchesDocFilter(d, NO_FILTER, NOW)).toBe(true);
  });
  it('places docs among notes by edit time, never above pinned ones', () => {
    const note = (id: string, at: number, pinned = false) =>
      ({ id, updatedAt: ago(at), pinned }) as unknown as Note;
    const out = mergeDocs(
      [note('p', 9e9, true), note('n1', 1000), note('n2', 5000)],
      [doc({ id: 'd1', updatedAt: ago(2000) }), doc({ id: 'd2', updatedAt: ago(9e9) })],
    );
    expect(out.map((x) => x.id)).toEqual(['p', 'n1', 'd1', 'n2', 'd2']);
  });
});
