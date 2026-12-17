import { classify, type LineInfo } from '@cache/core';
import { editSpan, onRaw, type Behind } from './nativeText';
import { caretAfter } from './rowsEdit';

/** How much of a line is its block marker (`## `, `- [ ] `): shown faint beside the input, never in it. */
export const prefixLen = (info: LineInfo | undefined): number => info?.marker ?? 0;

export const replaceRow = (lines: string[], row: number, text: string): string[] =>
  lines.map((l, i) => (i === row ? text : l));

export interface Typed {
  lines: string[];
  /** The caret as a column of the whole line. */
  col: number;
  /** The input must show other text than it holds (a mark was taken, a table formed): its caret is asked for. */
  moved: boolean;
}

/** Where a line's input text starts in the line, and the text the input held before the change. */
export interface DocBase {
  from: number;
  before: string;
  /** Edited from the raw text: the selection we hold is for the drawn text, so it says nothing. */
  raw?: boolean;
}

/** The line's input may still hold `raw`, which starts at column `from` of `line`. */
export interface DocBehind extends Behind {
  row: number;
  from: number;
  line: string;
}

/**
 * What the input's new `text` was edited from: the raw text the input may still hold, or the
 * line after its marker (see `onRaw`). Either way the line is what comes before `from`, then `text`.
 */
export function docBase(
  lines: string[],
  row: number,
  text: string,
  behind: DocBehind | null,
  now: number,
): DocBase {
  const line = lines[row] ?? '';
  const p = prefixLen(classify(lines)[row]);
  const live = behind?.row === row && behind.line === line ? behind : null;
  if (live && onRaw(line.slice(p), text, live, now))
    return { from: live.from, before: live.raw, raw: true };
  return { from: p, before: line.slice(p) };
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
  base: DocBase = docBase(lines, row, text, null, 0),
): Typed {
  const line = lines[row] ?? '';
  const next = replaceRow(lines, row, line.slice(0, base.from) + text);
  const info = classify(next)[row];
  // a burst after a taken mark (`# Low`): the caret follows the keys, not the asked drawn caret
  const col =
    base.from + (base.raw ? editSpan(base.before, text).to : caretAfter(base.before, text, sel));
  const moved = (next[row] ?? '').slice(prefixLen(info)) !== text || info?.kind === 'table';
  return { lines: next, col, moved };
}
