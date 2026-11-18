import { describe, expect, it } from 'vitest';
import { sideKey, splitPieces } from './splitPieces';
import { splitRows } from './splitRows';

const rows = (table: 'notes' | 'docs', mine: string, theirs: string) =>
  splitRows(table, splitPieces(mine, theirs), { mine, theirs });

describe('splitRows', () => {
  it('shows an unchanged line once on each side', () => {
    const [row] = rows('docs', 'a', 'a');
    expect(row?.left).toMatchObject({ kind: 'same', text: 'a', pick: null });
    expect(row?.right).toMatchObject({ kind: 'same', text: 'a', pick: null });
  });

  it('pairs a changed line, this computer as del and the other device as add', () => {
    const [row] = rows('docs', 'x', 'y');
    expect(row?.left).toMatchObject({ kind: 'del', text: 'x', pick: sideKey('mine', 0, 0, ['x']) });
    expect(row?.right).toMatchObject({
      kind: 'add',
      text: 'y',
      pick: sideKey('theirs', 0, 0, ['y']),
    });
  });

  it('pads the shorter side with a gap that cannot be picked', () => {
    const list = rows('notes', 'T\n- [ ] Oat\n- [ ] Rice', 'T\n- [ ] Oat\n- [ ] Rice\n- [ ] Eggs');
    expect(list).toHaveLength(4);
    expect(list[3]?.left).toMatchObject({ kind: 'gap', pick: null, text: '' });
    expect(list[3]?.right).toMatchObject({
      kind: 'add',
      text: 'Eggs',
      pick: sideKey('theirs', 0, 0, ['- [ ] Eggs']),
    });
  });

  it('keeps the rows of both sides level when a change has more lines on one side', () => {
    const list = rows('docs', 'a\nm1\nz', 'a\nt1\nt2\nz');
    expect(list.map((r) => [r.left.kind, r.right.kind])).toEqual([
      ['same', 'same'],
      ['del', 'add'],
      ['gap', 'add'],
      ['same', 'same'],
    ]);
  });

  it('shows a note as its title and its checklist as boxes, ticked ones done', () => {
    const text = 'Groceries\n- [ ] Oat milk\n- [x] Rice';
    const list = rows('notes', text, text);
    expect(list.map((r) => r.left.shape)).toEqual(['title', 'item', 'item']);
    expect(list[2]?.left).toMatchObject({ text: 'Rice', done: true });
    expect(list[1]?.left).toMatchObject({ text: 'Oat milk', done: false });
  });

  it('shows a differing title as a change, and a note that opens with a list without one', () => {
    const list = rows('notes', 'Shopping\n- [ ] Rice', 'Groceries\n- [ ] Rice');
    expect(list[0]?.left).toMatchObject({ kind: 'del', shape: 'title', text: 'Shopping' });
    expect(list[0]?.right).toMatchObject({ kind: 'add', shape: 'title', text: 'Groceries' });
    expect(rows('notes', '- [ ] Rice', '- [ ] Rice')[0]?.left.shape).toBe('item');
  });

  it('judges the title on each side by its own first line', () => {
    const list = rows('notes', '- [ ] Rice\nmore', 'Groceries\n- [ ] Rice\nmore');
    expect(list[0]?.right).toMatchObject({ kind: 'add', shape: 'title' });
    expect(list[1]?.left.shape).toBe('item');
    expect(list[2]?.left.shape).toBe('line');
  });

  it('shows a doc heading with its mark and a doc line as written', () => {
    const [h, p] = rows('docs', '## Plan\nbody **x**', '## Plan\nbody **x**');
    expect(h?.left).toMatchObject({ shape: 'heading', mark: '##', text: 'Plan' });
    expect(p?.left).toMatchObject({ shape: 'line', text: 'body **x**' });
  });

  it('has no title in a doc', () => {
    expect(rows('docs', 'Plan', 'Plan')[0]?.left.shape).toBe('line');
  });
});
