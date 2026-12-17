import { describe, expect, it } from 'vitest';
import * as bodyBlocks from '../noteView/bodyBlocks';
import { backspaceUnderImage, insertImageRows, isImageRow, reparse, withTail } from './imageRows';

const ID = '0f8e1c2a-0000-4000-8000-000000000001';
const LINE = `![](cache-image:${ID})`;
const counter = () => {
  let n = 100;
  return () => ++n;
};
const rowsOf = (md: string) => bodyBlocks.parseRows(md, counter());
const texts = (rows: bodyBlocks.Row[]) => rows.map((r) => r.text);

describe('image rows', () => {
  it('knows an image line, and a list item holding one is not a picture', () => {
    expect(rowsOf(LINE).map(isImageRow)).toEqual([true]);
    expect(rowsOf(`- ${LINE}`).map(isImageRow)).toEqual([false]);
  });

  it('gives a trailing image an empty row to write in, saving drops it', () => {
    const rows = withTail(rowsOf(`hi\n${LINE}`), counter());
    expect(texts(rows)).toEqual(['hi', LINE, '']);
    expect(bodyBlocks.serializeRows(rows)).toBe(`hi\n${LINE}`);
    expect(withTail(rows, counter())).toBe(rows);
  });

  it('inserts at the caret: the row splits, the caret lands after the image', () => {
    const rows = rowsOf('hello world');
    const at = { id: rows[0]!.id, offset: 5 };
    const edit = insertImageRows(rows, [LINE], at, counter());
    expect(texts(edit.rows)).toEqual(['hello', LINE, ' world']);
    expect(edit.focus).toEqual({ id: edit.rows[2]!.id, offset: 0 });
    expect(edit.added).toEqual([edit.rows[1]!.id]);
  });

  it('inserts at the end of the last row and leaves an empty row after the image', () => {
    const rows = rowsOf('hello');
    const edit = insertImageRows(rows, [LINE], { id: rows[0]!.id, offset: 5 }, counter());
    expect(texts(edit.rows)).toEqual(['hello', LINE, '']);
    expect(edit.focus?.id).toBe(edit.rows[2]!.id);
  });

  it('without a spot goes to the end, and an empty note becomes just the image', () => {
    const edit = insertImageRows(rowsOf(''), [LINE], null, counter());
    expect(bodyBlocks.serializeRows(edit.rows)).toBe(LINE);
    expect(edit.rows.at(-1)!.text).toBe('');
  });

  it('puts several pictures on rows of their own, in order', () => {
    const second = `![](cache-image:${ID.replace('1', '2')})`;
    const rows = rowsOf('a');
    const edit = insertImageRows(rows, [LINE, second], { id: rows[0]!.id, offset: 1 }, counter());
    expect(texts(edit.rows).slice(0, 3)).toEqual(['a', LINE, second]);
  });

  it('keeps the ids of rows that did not change when the text is read again', () => {
    const old = rowsOf(`a\n${LINE}\nb`);
    const next = reparse(old, `a\n${LINE}\nb\nc`, counter());
    expect(next.slice(0, 3).map((r) => r.id)).toEqual(old.map((r) => r.id));
  });

  describe('Backspace under an image', () => {
    it('removes an empty row and keeps the image', () => {
      const rows = rowsOf(`${LINE}\n`);
      const out = backspaceUnderImage(rows, rows[1]!.id)!;
      expect(texts(out)).toEqual([LINE]);
    });

    it('does nothing to a row with text', () => {
      const rows = rowsOf(`${LINE}\nabc`);
      expect(backspaceUnderImage(rows, rows[1]!.id)).toBe(rows);
    });

    it('is not for a list item, nor for a row under text', () => {
      const list = rowsOf(`${LINE}\n- a`);
      expect(backspaceUnderImage(list, list[1]!.id)).toBeNull();
      const plain = rowsOf('a\nb');
      expect(backspaceUnderImage(plain, plain[1]!.id)).toBeNull();
    });

    it('never merges the image line into the row below', () => {
      const rows = rowsOf(`${LINE}\nabc`);
      const merged = bodyBlocks.backspaceAtStart(rows, rows[1]!.id)!;
      expect(texts(merged.rows)[0]).toContain('abc'); // what the plain edit would do
      expect(backspaceUnderImage(rows, rows[1]!.id)).toBe(rows); // and why it is never asked
    });
  });
});
