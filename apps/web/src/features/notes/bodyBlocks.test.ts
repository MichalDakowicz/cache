import { describe, expect, it } from 'vitest';
import {
  appendTag,
  backspaceAtStart,
  parseRows,
  pasteRows,
  serializeRows,
  setText,
  shiftLevel,
  splitRow,
  toChecklistRows,
  toggleRow,
  typedMarker,
} from './bodyBlocks';
import { bulletLines, checklistLevels } from './noteText';
import { markers } from './orderedMarkers';

const ids = () => {
  let n = 0;
  return () => ++n;
};
const rowsOf = (body: string) => parseRows(body, ids());

describe('parseRows / serializeRows', () => {
  it('round-trips checklist and plain lines', () => {
    const body = 'milk\n- [ ] eggs\n- [x] bread\n  - [ ] nested\n\nend';
    expect(serializeRows(rowsOf(body))).toBe(body);
  });

  it('reads checked state and keeps code fences plain', () => {
    const rows = rowsOf('- [x] a\n```\n- [ ] not a box\n```');
    expect(rows.map((r) => r.check)).toEqual([true, false, false, false]);
    expect(rows[0]).toMatchObject({ done: true, text: 'a' });
  });

  it('drops empty rows at the end only', () => {
    expect(serializeRows(rowsOf('- [ ] a\n- [ ] \n- [ ] b\n- [ ] \n'))).toBe(
      '- [ ] a\n- [ ] \n- [ ] b',
    );
  });

  it('gives an empty body one plain row', () => {
    expect(rowsOf('')).toHaveLength(1);
    expect(serializeRows(rowsOf(''))).toBe('');
  });
});

describe('splitRow', () => {
  it('starts a new unchecked box below and focuses it', () => {
    const rows = rowsOf('- [x] buy milk');
    const edit = splitRow(rows, rows[0]!.id, 12, 12, ids());
    expect(edit.rows).toHaveLength(2);
    expect(edit.rows[1]).toMatchObject({ check: true, done: false, text: '' });
    expect(edit.focus).toEqual({ id: edit.rows[1]!.id, offset: 0 });
  });

  it('moves the text after the caret into the new box', () => {
    const rows = rowsOf('- [ ] buy milk');
    const edit = splitRow(rows, rows[0]!.id, 3, 3, ids());
    expect(edit.rows.map((r) => r.text)).toEqual(['buy', ' milk']);
  });

  it('leaves the list on an empty box', () => {
    const rows = rowsOf('- [ ] a\n- [ ] ');
    const edit = splitRow(rows, rows[1]!.id, 0, 0, ids());
    expect(edit.rows[1]).toMatchObject({ check: false, text: '' });
    expect(edit.rows).toHaveLength(2);
  });

  it('splits plain rows into plain rows', () => {
    const rows = rowsOf('hello world');
    const edit = splitRow(rows, rows[0]!.id, 5, 5, ids());
    expect(edit.rows.map((r) => [r.check, r.text])).toEqual([
      [false, 'hello'],
      [false, ' world'],
    ]);
  });
});

describe('backspaceAtStart', () => {
  it('turns a box into a plain line, then merges up', () => {
    const rows = rowsOf('top\n- [ ] item');
    const first = backspaceAtStart(rows, rows[1]!.id)!;
    expect(first.rows[1]).toMatchObject({ check: false, text: 'item' });
    const second = backspaceAtStart(first.rows, rows[1]!.id)!;
    expect(second.rows).toHaveLength(1);
    expect(second.rows[0]!.text).toBe('topitem');
    expect(second.focus).toEqual({ id: rows[0]!.id, offset: 3 });
  });

  it('does nothing on the first plain row', () => {
    const rows = rowsOf('a');
    expect(backspaceAtStart(rows, rows[0]!.id)).toBeNull();
  });
});

describe('bullets', () => {
  it('loads "- foo" as a bullet and keeps boxes as boxes', () => {
    const rows = rowsOf('- foo\n* bar\n- [ ] box');
    expect(rows.map((r) => [r.bullet, r.check])).toEqual([
      [true, false],
      [true, false],
      [false, true],
    ]);
    expect(serializeRows(rows)).toBe('- foo\n- bar\n- [ ] box');
  });

  it('Enter continues a bullet, an empty bullet leaves the list', () => {
    const gen = ids();
    const rows = parseRows('- foo', gen);
    const edit = splitRow(rows, rows[0]!.id, 3, 3, gen);
    expect(edit.rows[1]).toMatchObject({ bullet: true, check: false, text: '' });
    const out = splitRow(edit.rows, edit.rows[1]!.id, 0, 0, ids());
    expect(out.rows[1]).toMatchObject({ bullet: false, check: false });
    expect(serializeRows(out.rows)).toBe('- foo');
  });

  it('Backspace at the start turns a bullet into a plain row', () => {
    const rows = rowsOf('- foo');
    const edit = backspaceAtStart(rows, rows[0]!.id)!;
    expect(edit.rows[0]).toMatchObject({ bullet: false, text: 'foo' });
  });

  it('toChecklistRows turns bullets into boxes', () => {
    expect(serializeRows(toChecklistRows(rowsOf('- a\nb'), ids()).rows)).toBe('- [ ] a\n- [ ] b');
  });
});

describe('typedMarker', () => {
  const typed = (text: string) => {
    const rows = setText(rowsOf('x'), 1, text);
    return { rows, id: rows[0]!.id };
  };

  it('turns "- " and "* " at the start into a bullet, not a box', () => {
    for (const prefix of ['- ', '* ']) {
      const { rows, id } = typed(`${prefix}milk`);
      expect(typedMarker(rows, id, 2)?.rows[0]).toMatchObject({
        bullet: true,
        check: false,
        text: 'milk',
      });
    }
  });

  it('turns "[] " and "[ ] " into a box, also on a bullet row', () => {
    for (const prefix of ['[] ', '[ ] ']) {
      const { rows, id } = typed(`${prefix}milk`);
      expect(typedMarker(rows, id, prefix.length)?.rows[0]).toMatchObject({
        check: true,
        bullet: false,
        text: 'milk',
      });
    }
    const own = setText(rowsOf('- a'), 1, '[] a');
    expect(typedMarker(own, 1, 3)?.rows[0]).toMatchObject({ check: true, bullet: false });
  });

  it('ignores a caret elsewhere and rows that are already boxes', () => {
    const { rows, id } = typed('- milk');
    expect(typedMarker(rows, id, 6)).toBeNull();
    const box = rowsOf('- [ ] ');
    expect(typedMarker(box, box[0]!.id, 2)).toBeNull();
  });
});
describe('levels', () => {
  const gen = () => ids();

  it('reads two spaces or a tab as one level, capped at four', () => {
    const rows = rowsOf('- a\n  - b\n\t- [ ] c\n          - d');
    expect(rows.map((r) => r.level)).toEqual([0, 1, 1, 4]);
    expect(serializeRows(rows)).toBe('- a\n  - b\n  - [ ] c\n        - d');
  });

  it('Tab indents and Shift+Tab outdents list rows within 0..4', () => {
    let rows = rowsOf('- a');
    const id = rows[0]!.id;
    for (let i = 0; i < 6; i++) rows = shiftLevel(rows, id, 1)!;
    expect(rows[0]!.level).toBe(4);
    for (let i = 0; i < 6; i++) rows = shiftLevel(rows, id, -1)!;
    expect(rows[0]!.level).toBe(0);
  });

  it('leaves plain rows alone', () => {
    expect(shiftLevel(rowsOf('plain'), 1, 1)).toBeNull();
  });

  it('Enter keeps the level of a list row', () => {
    const g = gen();
    const rows = shiftLevel(parseRows('- [ ] a', g), 1, 1)!;
    const edit = splitRow(rows, 1, 1, 1, g);
    expect(edit.rows[1]).toMatchObject({ check: true, level: 1 });
  });

  it('Enter on an empty indented row outdents, at level 0 it leaves the list', () => {
    const rows = shiftLevel(rowsOf('- '), 1, 1)!;
    const once = splitRow(rows, 1, 0, 0, ids());
    expect(once.rows[0]).toMatchObject({ bullet: true, level: 0 });
    const twice = splitRow(once.rows, 1, 0, 0, ids());
    expect(twice.rows[0]).toMatchObject({ bullet: false, check: false });
  });

  it('Backspace at the start outdents first, then makes the row plain', () => {
    const rows = shiftLevel(rowsOf('- a'), 1, 1)!;
    const once = backspaceAtStart(rows, 1)!;
    expect(once.rows[0]).toMatchObject({ bullet: true, level: 0 });
    const twice = backspaceAtStart(once.rows, 1)!;
    expect(twice.rows[0]).toMatchObject({ bullet: false, text: 'a' });
  });

  it('keeps the level when a bullet becomes a box', () => {
    const rows = setText(shiftLevel(rowsOf('- a'), 1, 1)!, 1, '[] a');
    expect(typedMarker(rows, 1, 3)?.rows[0]).toMatchObject({ check: true, level: 1 });
  });

  it('card helpers see the same levels', () => {
    expect(checklistLevels('```\n- [ ] x\n```\n- [ ] a\n  - [x] b')).toEqual([0, 1]);
    expect(bulletLines('- a\n  - b')).toBe('• a\n    • b');
  });
});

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

describe('toChecklistRows / toggleRow / appendTag', () => {
  it('makes filled lines boxes and starts one on an empty body', () => {
    const rows = rowsOf('a\n\nb');
    expect(serializeRows(toChecklistRows(rows, ids()).rows)).toBe('- [ ] a\n\n- [ ] b');
    expect(serializeRows(toChecklistRows(rowsOf(''), ids()).rows)).toBe('');
    expect(toChecklistRows(rowsOf(''), ids()).rows[0]).toMatchObject({ check: true });
  });

  it('toggles one row', () => {
    const rows = rowsOf('- [ ] a\n- [ ] b');
    expect(serializeRows(toggleRow(rows, rows[1]!.id))).toBe('- [ ] a\n- [x] b');
  });

  it('adds a hash after the last text', () => {
    expect(serializeRows(appendTag(rowsOf('note')).rows)).toBe('note #');
    expect(serializeRows(appendTag(rowsOf('')).rows)).toBe('#');
  });
});

describe('pasteRows', () => {
  it('keeps single lines in the row', () => {
    const rows = rowsOf('ab');
    const edit = pasteRows(rows, rows[0]!.id, 1, 1, 'X', ids());
    expect(edit.rows[0]!.text).toBe('aXb');
    expect(edit.focus).toEqual({ id: rows[0]!.id, offset: 2 });
  });

  it('turns pasted lines into rows, boxes included', () => {
    const rows = rowsOf('ab');
    const edit = pasteRows(rows, rows[0]!.id, 1, 1, 'x\n- [ ] y\r\nz', ids());
    expect(serializeRows(edit.rows)).toBe('ax\n- [ ] y\nzb');
  });
});
