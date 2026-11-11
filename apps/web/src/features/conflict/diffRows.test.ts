import { describe, expect, it } from 'vitest';
import { diffRows } from './diffRows';

const labels = { mine: 'This computer', other: 'Phone' };

describe('diffRows', () => {
  it('marks this computer as deleted, the other device as added, the rest plain', () => {
    const rows = diffRows('docs', 'a\nb\nc', 'a\nB\nc', labels);
    expect(rows).toEqual([
      { kind: 'same', who: '', text: 'a', done: false },
      { kind: 'del', who: 'This computer', text: 'b', done: false },
      { kind: 'add', who: 'Phone', text: 'B', done: false },
      { kind: 'same', who: '', text: 'c', done: false },
    ]);
  });

  it('shows a note checklist line as its item text, ticked items as done', () => {
    const rows = diffRows(
      'notes',
      '- [ ] Oat milk\n- [x] Rice\n- [ ] Coffee beans',
      '- [ ] Oat milk\n- [x] Rice\n- [ ] Coffee beans — the dark roast\n- [ ] Eggs',
      labels,
    );
    expect(rows.map((r) => [r.kind, r.text, r.done])).toEqual([
      ['same', 'Oat milk', false],
      ['same', 'Rice', true],
      ['del', 'Coffee beans', false],
      ['add', 'Coffee beans — the dark roast', false],
      ['add', 'Eggs', false],
    ]);
  });

  it('strips an indented item marker, and a changed tick shows on both sides', () => {
    const rows = diffRows('notes', '  - [ ] Rice', '  - [X] Rice', labels);
    expect(rows.map((r) => [r.kind, r.text, r.done])).toEqual([
      ['del', 'Rice', false],
      ['add', 'Rice', true],
    ]);
  });

  it('leaves docs and plain note lines as written', () => {
    expect(diffRows('docs', '- [ ] task', '- [ ] task', labels)[0]?.text).toBe('- [ ] task');
    const same = 'Note\n- plain';
    expect(diffRows('notes', same, same, labels)[0]?.text).toBe('- plain');
  });
});

describe('a note title line', () => {
  it('leaves out a title that is the same on both sides', () => {
    const rows = diffRows(
      'notes',
      'Groceries\n- [ ] Rice\n- [ ] Eggs',
      'Groceries\n- [ ] Rice\n- [ ] Milk',
      labels,
    );
    expect(rows.map((r) => [r.kind, r.text])).toEqual([
      ['same', 'Rice'],
      ['del', 'Eggs'],
      ['add', 'Milk'],
    ]);
  });

  it('shows a title that differs like any other line', () => {
    const rows = diffRows('notes', 'Shopping\n- [ ] Rice', 'Groceries\n- [ ] Rice', labels);
    expect(rows.map((r) => [r.kind, r.text])).toEqual([
      ['del', 'Shopping'],
      ['add', 'Groceries'],
      ['same', 'Rice'],
    ]);
  });

  it('keeps an untitled note whole, and a doc heading that matches', () => {
    expect(diffRows('notes', '- [ ] Rice', '- [ ] Rice\n- [ ] Eggs', labels)).toHaveLength(2);
    expect(diffRows('docs', '# Plan\nx', '# Plan\ny', labels).map((r) => r.text)).toEqual([
      '# Plan',
      'x',
      'y',
    ]);
  });

  it('handles a side that is only the title', () => {
    const rows = diffRows('notes', 'Groceries', 'Groceries\nRice', labels);
    expect(rows.map((r) => [r.kind, r.text])).toEqual([['add', 'Rice']]);
    expect(diffRows('notes', 'Groceries', 'Groceries', labels)).toEqual([]);
  });
});
