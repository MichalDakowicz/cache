import { describe, expect, it } from 'vitest';
import {
  backspaceAtStart,
  parseRows,
  serializeRows,
  setText,
  shiftLevel,
  splitRow,
  toChecklistRows,
  typedMarker,
} from '../src/noteView/bodyBlocks';
import { bulletLines } from '../src/noteView/noteText';
import { markers } from '../src/noteView/orderedMarkers';

const ids = () => {
  let n = 0;
  return () => ++n;
};
const rowsOf = (body: string) => parseRows(body, ids());
describe('ordered rows', () => {
  it('parses "N. text" and "a. text" and renumbers on save', () => {
    const rows = rowsOf('5. one\n7. two\n\na. x\nb. y');
    expect(rows.map((r) => r.ordered)).toEqual(['num', 'num', null, 'alpha', 'alpha']);
    expect(serializeRows(rows)).toBe('1. one\n2. two\n\na. x\nb. y');
  });

  it('restarts after a plain row, and nested levels restart under each parent', () => {
    const body = '1. a\n  a. x\n  b. y\n2. b\n  a. z\ntext\n1. again';
    expect(markers(rowsOf(body))).toEqual(['1', 'a', 'b', '2', 'a', '', '1']);
    expect(serializeRows(rowsOf(body))).toBe(body);
  });

  it('restarts when the kind changes at a level', () => {
    expect(markers(rowsOf('1. a\n2. b\na. c\nb. d'))).toEqual(['1', '2', 'a', 'b']);
  });

  it('stops at z', () => {
    const body = Array.from({ length: 28 }, () => 'a. x').join('\n');
    const labels = markers(rowsOf(body));
    expect(labels[25]).toBe('z');
    expect(labels[27]).toBe('z');
  });

  it('renumbers when a row is indented, removed or added', () => {
    let rows = rowsOf('1. a\n2. b\n3. c');
    rows = shiftLevel(rows, rows[1]!.id, 1)!;
    expect(serializeRows(rows)).toBe('1. a\n  1. b\n2. c');
    rows = rows.filter((r) => r.text !== 'b');
    expect(serializeRows(rows)).toBe('1. a\n2. c');
  });

  it('Enter continues the list with the same kind and level', () => {
    const gen = ids();
    const rows = parseRows('1. a', gen);
    const edit = splitRow(rows, rows[0]!.id, 1, 1, gen);
    expect(edit.rows[1]).toMatchObject({ ordered: 'num', level: 0, text: '' });
    edit.rows[1]!.text = 'b';
    expect(serializeRows(edit.rows)).toBe('1. a\n2. b');
  });

  it('Enter on an empty row outdents, then leaves the list', () => {
    const rows = shiftLevel(rowsOf('a. '), 1, 1)!;
    const once = splitRow(rows, 1, 0, 0, ids());
    expect(once.rows[0]).toMatchObject({ ordered: 'alpha', level: 0 });
    const twice = splitRow(once.rows, 1, 0, 0, ids());
    expect(twice.rows[0]).toMatchObject({ ordered: null, check: false });
  });

  it('Backspace at the start outdents, then makes the row plain', () => {
    const rows = shiftLevel(rowsOf('1. a'), 1, 1)!;
    const once = backspaceAtStart(rows, 1)!;
    expect(once.rows[0]).toMatchObject({ ordered: 'num', level: 0 });
    expect(backspaceAtStart(once.rows, 1)!.rows[0]).toMatchObject({ ordered: null, text: 'a' });
  });

  it('typing "1. " or "a. " at the start of a plain row converts it', () => {
    const num = setText(rowsOf('x'), 1, '12. milk');
    expect(typedMarker(num, 1, 4)?.rows[0]).toMatchObject({ ordered: 'num', text: 'milk' });
    const alpha = setText(rowsOf('x'), 1, 'a. milk');
    expect(typedMarker(alpha, 1, 3)?.rows[0]).toMatchObject({ ordered: 'alpha', text: 'milk' });
    const bullet = rowsOf('- 1. milk');
    expect(typedMarker(bullet, 1, 3)).toBeNull();
  });

  it('"[] " turns an ordered row into a box', () => {
    const rows = setText(rowsOf('1. a'), 1, '[] a');
    expect(typedMarker(rows, 1, 3)?.rows[0]).toMatchObject({ check: true, ordered: null });
  });

  it('the checklist command turns ordered rows into boxes', () => {
    expect(serializeRows(toChecklistRows(rowsOf('1. a\nb'), ids()).rows)).toBe('- [ ] a\n- [ ] b');
  });

  it('cards show the number or letter', () => {
    expect(bulletLines('3. a\n  c. b\nplain')).toBe('1. a\n    a. b\nplain');
  });
});
