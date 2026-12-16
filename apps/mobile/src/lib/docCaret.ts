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

/**
 * A chunked or fast keyboard puts the next characters in the native input before the redraw that
 * removed the marker from it arrives, so the events that follow still carry the marker: the raw
 * native text, which started as `line.slice(from)` and grows by appending.
 */
export interface Stale {
  row: number;
  from: number;
  /** The raw native text of the last event. */
  raw: string;
  /** The line as stored after it; any other edit breaks the chain. */
  line: string;
}

/**
 * Like `typedPlain`, but a text that carries on from a stale native one is read as what it adds
 * to the line, so one event of any length stores the same line as typing it slowly.
 */
export function typedChunk(
  lines: string[],
  row: number,
  text: string,
  sel: { start: number; end: number } | undefined,
  stale: Stale | null,
): { typed: Typed; stale: Stale | null } {
  const p = prefixLen(classify(lines)[row]);
  const line = lines[row] ?? '';
  const carry =
    stale?.row === row &&
    stale.line === line &&
    text.length > stale.raw.length &&
    text.startsWith(stale.raw);
  const from = carry ? stale.from : p;
  const typed = carry
    ? typedPlain(lines, row, (line.slice(0, from) + text).slice(p), undefined)
    : typedPlain(lines, row, text, sel);
  const grew = prefixLen(classify(typed.lines)[row]) > p;
  const next = carry || grew ? { row, from, raw: text, line: typed.lines[row] ?? '' } : null;
  return { typed, stale: next };
}
