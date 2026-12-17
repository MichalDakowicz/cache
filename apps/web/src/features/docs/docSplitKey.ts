import { backspace, enter, forwardDelete, type DocEdit } from '@cache/core';
import { replaceAt } from './lineText';

/**
 * What Enter (over a selection too), Backspace at a line's start and Delete at its end do to the
 * lines. Null: the key is taken but changes nothing; undefined: it is left to the browser.
 */
export function splitKey(
  key: string,
  lines: string[],
  row: number,
  start: number,
  end: number,
): DocEdit | null | undefined {
  const text = lines[row] ?? '';
  if (key === 'enter') {
    const cut =
      start === end ? lines : replaceAt(lines, row, text.slice(0, start) + text.slice(end));
    return enter(cut, row, start);
  }
  if (start !== end) return undefined;
  if (key === 'backspace' && start === 0) return backspace(lines, row);
  if (key === 'delete' && start === text.length) return forwardDelete(lines, row);
  return undefined;
}
