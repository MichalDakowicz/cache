import { describe, expect, it } from 'vitest';
import {
  appendTag,
  backspaceAtStart,
  parseRows,
  pasteRows,
  serializeRows,
  splitRow,
  toChecklistRows,
  toggleRow,
  typedBox,
} from './bodyBlocks';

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

describe('typedBox', () => {
  it('converts "- " and "[] " typed at the start', () => {
    const dash = rowsOf('- ');
    expect(typedBox(dash, dash[0]!.id, 2)?.rows[0]).toMatchObject({ check: true, text: '' });
    const brackets = rowsOf('[] milk');
    expect(typedBox(brackets, brackets[0]!.id, 3)?.rows[0]).toMatchObject({
      check: true,
      text: 'milk',
    });
  });

  it('ignores a caret elsewhere and rows that are already boxes', () => {
    const rows = rowsOf('- milk');
    expect(typedBox(rows, rows[0]!.id, 6)).toBeNull();
    const box = rowsOf('- [ ] ');
    expect(typedBox(box, box[0]!.id, 2)).toBeNull();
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
