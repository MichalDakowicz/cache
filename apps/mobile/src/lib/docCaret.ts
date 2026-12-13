import { classify, type LineInfo } from '@cache/core';
import { caretAfter } from './rowsEdit';

/** How much of a line is its block marker (`## `, `- [ ] `): shown faint beside the input, never in it. */
export const prefixLen = (info: LineInfo | undefined): number => info?.marker ?? 0;

export const replaceRow = (lines: string[], row: number, text: string): string[] =>
  lines.map((l, i) => (i === row ? text : l));

export interface Typed {
  lines: string[];
  /** The caret as a column of the whole line. */
  col: number;
  /** The line is a different kind now (a mark was typed, a table formed): its input must be asked for the caret. */
  moved: boolean;
}

/**
 * The line after its input text changed. The input holds only what follows the marker; typing
 * `## ` changes the marker, so the input's text changes under the caret and the caret is asked for.
 */
export function typedPlain(
  lines: string[],
  row: number,
  text: string,
  sel: { start: number; end: number } | undefined,
): Typed {
  const before = lines[row] ?? '';
  const p = prefixLen(classify(lines)[row]);
  const next = replaceRow(lines, row, before.slice(0, p) + text);
  const info = classify(next)[row];
  const col = p + caretAfter(before.slice(p), text, sel);
  return { lines: next, col, moved: prefixLen(info) !== p || info?.kind === 'table' };
}
