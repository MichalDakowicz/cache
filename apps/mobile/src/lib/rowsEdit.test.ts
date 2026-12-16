import { describe, expect, it } from 'vitest';
import { bodyBlocks as B, toggleChecklistItem } from '@cache/core';
import {
  caretAfter,
  reuseIds,
  roundTrip,
  sameBody,
  tickRow,
  typed,
  typedChunk,
  type RowStale,
} from './rowsEdit';

const ids = () => {
  let n = 100;
  return () => ++n;
};
const rowsOf = (body: string) => {
  let n = 0;
  return B.parseRows(body, () => ++n);
};
const text = (rows: B.Row[]) => B.serializeRows(rows);

describe('stored format', () => {
  it('keeps every kind of line as the web writes it', () => {
    const body = [
      'Title',
      '- [ ] one',
      '  - [x] nested',
      '- bullet',
      '1. first',
      '2. second',
      'a. lettered',
      '---',
      'tail #ideas',
    ].join('\n');
    expect(roundTrip(body)).toBe(body);
  });

  it('drops empty rows at the end so a spare box is not saved', () => {
    expect(text([...rowsOf('- [ ] a'), ...rowsOf('- [ ] ').map((r) => ({ ...r, id: 9 }))])).toBe(
      '- [ ] a',
    );
  });
});

describe('Enter', () => {
  it('continues a checklist with an unticked item', () => {
    const rows = rowsOf('- [x] done');
    const { rows: next } = B.splitRow(rows, 1, 4, 4, ids());
    expect(text(next)).toBe('- [x] done');
    expect(next).toHaveLength(2);
    expect(next[1]).toMatchObject({ check: true, done: false, text: '' });
  });

  it('splits a bullet at the caret', () => {
    const { rows } = B.splitRow(rowsOf('- sauna games'), 1, 5, 5, ids());
    expect(rows.map((r) => r.text)).toEqual(['sauna', ' games']);
    expect(rows.every((r) => r.bullet)).toBe(true);
  });

  it('ends the list on an empty item', () => {
    const rows = [...rowsOf('- [ ] a'), { ...rowsOf('- [ ] ')[0]!, id: 7 }];
    const { rows: next } = B.splitRow(rows, 7, 0, 0, ids());
    expect(next[1]).toMatchObject({ check: false, bullet: false, text: '' });
  });
});

describe('Backspace at the start', () => {
  it('turns an empty list item into plain text', () => {
    const rows = [...rowsOf('x'), { ...rowsOf('- [ ] ')[0]!, id: 7 }];
    const edit = B.backspaceAtStart(rows, 7)!;
    expect(edit.rows[1]).toMatchObject({ check: false, text: '' });
  });

  it('joins a plain row with the one above', () => {
    const edit = B.backspaceAtStart(rowsOf('ab\ncd'), 2)!;
    expect(edit.rows.map((r) => r.text)).toEqual(['abcd']);
    expect(edit.focus).toEqual({ id: 1, offset: 2 });
  });
});

describe('ticking', () => {
  it('writes the same text as toggling the stored line', () => {
    const body = 'T\n- [ ] a\n- [x] b\n- [ ] c';
    const rows = rowsOf(body);
    expect(text(tickRow(rows, 4))).toBe(toggleChecklistItem(body, 2));
    expect(text(tickRow(rows, 3))).toBe(toggleChecklistItem(body, 1));
  });
});

describe('typed', () => {
  it('turns "- " at the start into a bullet', () => {
    const edit = typed(rowsOf(''), 1, '- ', 2, ids());
    expect(edit.rows[0]).toMatchObject({ bullet: true, text: '' });
  });

  it('turns "[] " into a checkbox and "1. " into a numbered item', () => {
    expect(typed(rowsOf(''), 1, '[] ', 3, ids()).rows[0]).toMatchObject({ check: true });
    expect(typed(rowsOf(''), 1, '1. ', 3, ids()).rows[0]).toMatchObject({ ordered: 'num' });
  });

  it('leaves ordinary typing alone', () => {
    const edit = typed(rowsOf('hi'), 1, 'hi there', 8, ids());
    expect(edit.rows[0]?.text).toBe('hi there');
    expect(edit.focus).toBeUndefined();
  });

  it('makes rows of a pasted run of lines', () => {
    const edit = typed(rowsOf('x'), 1, 'one\n- [ ] two', 13, ids());
    expect(text(edit.rows)).toBe('one\n- [ ] two');
  });
});

describe('caretAfter', () => {
  it('moves the caret past typed text', () => {
    expect(caretAfter('hello', '- hello', { start: 0, end: 0 })).toBe(2);
    expect(caretAfter('', '-', { start: 0, end: 0 })).toBe(1);
  });

  it('moves it back on a delete and to the start of a replaced selection', () => {
    expect(caretAfter('abc', 'ab', { start: 3, end: 3 })).toBe(2);
    expect(caretAfter('abcdef', 'af', { start: 1, end: 5 })).toBe(1);
  });

  it('is at the end when no caret was reported, and never outside the text', () => {
    expect(caretAfter('a', 'ab', undefined)).toBe(2);
    expect(caretAfter('a', '', { start: 0, end: 0 })).toBe(0);
  });
});

describe('reuseIds', () => {
  const rows = (ids: number[]): B.Row[] =>
    ids.map((id) => ({
      id,
      check: false,
      bullet: false,
      ordered: null,
      done: false,
      level: 0,
      text: '',
    }));

  it('hands the old ids back by position and new ones after', () => {
    let n = 100;
    const next = reuseIds(rows([7, 8]), () => ++n);
    expect([next(), next(), next(), next()]).toEqual([7, 8, 101, 102]);
  });

  it('keeps every id of a reparsed body of the same shape', () => {
    const old = B.parseRows('a\n- b\nc', () => 5);
    let id = 0;
    const first = B.parseRows('a\n- b\nc', () => ++id);
    const again = B.parseRows(
      'a\n- bb\nc',
      reuseIds(first, () => ++id),
    );
    expect(again.map((r) => r.id)).toEqual(first.map((r) => r.id));
    expect(old).toHaveLength(3);
  });
});

describe('sameBody', () => {
  const canonical = (body: string) => roundTrip(body);

  it('is the same text', () => {
    expect(sameBody('a\n- b', 'a\n- b', canonical)).toBe(true);
  });

  it('is the same when the editor writes the incoming text differently', () => {
    expect(sameBody('a\n- b', 'a\n* b\n\n', canonical)).toBe(true);
  });

  it('is different when the text really changed', () => {
    expect(sameBody('a', 'b', canonical)).toBe(false);
  });
});

describe('typedChunk', () => {
  /** The native input runs ahead: each event is a longer prefix of the text, with no redraw between. */
  const stream = (word: string) => {
    let rows = rowsOf('');
    let stale: RowStale | null = null;
    for (let i = 1; i <= word.length; i++) {
      const r = typedChunk(rows, 1, word.slice(0, i), i, ids(), stale);
      rows = r.edit.rows;
      stale = r.stale;
    }
    return text(rows);
  };
  const once = (word: string) => text(typedChunk(rowsOf(''), 1, word, 0, ids(), null).edit.rows);

  it.each([
    ['- a', { bullet: true, text: 'a' }],
    ['1. x', { ordered: 'num', text: 'x' }],
    ['- [ ] t', { check: true, text: 't' }],
    ['[ ] t', { check: true, text: 't' }],
  ])('%s: one event and a stream make the same row', (word, row) => {
    expect(once(word)).toBe(stream(word));
    const rows = B.parseRows(stream(word), ids());
    expect(rows[0]).toMatchObject(row);
  });

  it('a stream stores the item once, with the text after the mark', () => {
    expect(stream('- a b')).toBe('- a b');
    expect(stream('1. x y')).toBe('1. x y');
    expect(stream('- [ ] t u')).toBe('- [ ] t u');
  });
});
