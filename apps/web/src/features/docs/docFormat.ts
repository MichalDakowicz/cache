import type { MutableRefObject } from 'react';
import { tabText } from '@cache/core';
import { isMacPlatform } from '../../lib/shortcutLabel';
import { cellColumn, cellValue, setCell } from '../../lib/mdTable';
import type { Edit } from './docEdit';
import { classify, type LineInfo } from './docLines';
import { inlineTokens, type InlineToken, type InlineType } from './mdInline';

const MARKERS: Record<string, string> = { b: '**', i: '*', e: '`', x: '~~' };

/** The marker a Ctrl (Cmd on a Mac) shortcut stands for (Shift+X for strikethrough), or null. */
export function formatMarker(
  e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean },
  mac = isMacPlatform(),
): string | null {
  if (!(mac ? e.metaKey : e.ctrlKey) || e.altKey) return null;
  const key = e.key.toLowerCase();
  return e.shiftKey === (key === 'x') ? (MARKERS[key] ?? null) : null;
}

const run = (s: string, ch: string, from: number, step: 1 | -1) => {
  let n = 0;
  while (s[from + (step < 0 ? -1 - n : n)] === ch) n++;
  return n;
};
/** `**x**` carries bold but no italic: a single marker needs an odd run of its character. */
const closes = (n: number, marker: string) =>
  marker.length === 1 ? n % 2 === 1 : n >= marker.length;
const TYPE: Record<string, InlineType> = { '**': 'bold', '*': 'italic', '`': 'code', '~~': 'strike' };

/** The delimiter ranges of every token of this marker's kind, nested ones included. */
const delimiters = (tokens: InlineToken[], type: InlineType): [number, number][] =>
  tokens.flatMap((t) => [
    ...(t.type === type ? [t.open, t.close] : []),
    ...(t.children ? delimiters(t.children, type) : []),
  ]);


const cut = (s: string, cuts: [number, number][]) =>
  s.split('').filter((_, i) => !cuts.some(([from, to]) => i >= from && i < to)).join('');

/** The text without the delimiters of this marker's own tokens; code, links and stray characters stay. */
const stripMarker = (s: string, marker: string) =>
  cut(s, delimiters(inlineTokens(s), TYPE[marker]!));

/** The tokens that each wrap the whole of the previous one: what a selection is made of from edge to edge. */
const wholeChain = (tokens: InlineToken[], length: number, from: number): InlineToken[] => {
  const t = tokens[0];
  if (tokens.length !== 1 || !t || t.open[0] !== from || t.close[1] !== from + length) return [];
  return [t, ...wholeChain(t.children ?? [], t.text.length, t.at)];
};

/** The innermost token of this marker's kind whose text holds [start, end]. */
const enclosing = (
  tokens: InlineToken[],
  text: string,
  marker: string,
  start: number,
  end: number,
): InlineToken | undefined => {
  for (const t of tokens) {
    if (t.at > start || end > t.at + t.text.length) continue;
    const inner = t.children && enclosing(t.children, text, marker, start, end);
    if (inner) return inner;
    if (t.type === TYPE[marker] && text.slice(...t.open) === marker) return t;
  }
};

/**
 * The selection taken out of the token around it: both sides keep their markers (spaces stay
 * outside them, an empty side loses them) and a nested token the selection touches stays whole.
 */
function splitToken(text: string, t: InlineToken, start: number, end: number, marker: string) {
  const kids = (t.children ?? []).filter((k) => k.type !== 'text' && k.open[0] < end && k.close[1] > start);
  const from = Math.min(start, ...kids.map((k) => k.open[0]));
  const to = Math.max(end, ...kids.map((k) => k.close[1]));
  const left = text.slice(t.at, from);
  const right = text.slice(to, t.at + t.text.length);
  const l = left.trimEnd();
  const r = right.trimStart();
  const wrap = (s: string) => (s ? marker + s + marker : '');
  const head = text.slice(0, t.open[0]) + wrap(l) + left.slice(l.length);
  const mid = text.slice(from, to);
  const tail = right.slice(0, right.length - r.length) + wrap(r) + text.slice(t.close[1]);
  return { text: head + mid + tail, start: head.length + (start - from), end: head.length + (end - from) };
}

/**
 * Wraps, or unwraps, text[start..end] in a marker; returns the new text and selection.
 * Spaces at the selection's edges stay outside the markers (`**word **` would not render).
 */
export function toggleMarker(text: string, start: number, end: number, marker: string) {
  const n = marker.length;
  const ch = marker[0]!;
  while (start < end && /\s/.test(text[start]!)) start++;
  while (end > start && /\s/.test(text[end - 1]!)) end--;
  const sel = text.slice(start, end);
  if (closes(run(text, ch, start, -1), marker) && closes(run(text, ch, end, 1), marker)) {
    return {
      text: text.slice(0, start - n) + sel + text.slice(end + n),
      start: start - n,
      end: end - n,
    };
  }
  const hit = wholeChain(inlineTokens(sel), sel.length, 0).find((t) => t.type === TYPE[marker]);
  if (hit) {
    const cuts = [hit.open, hit.close];
    const width = cuts.reduce((w, [from, to]) => w + to - from, 0);
    return { text: text.slice(0, start) + cut(sel, cuts) + text.slice(end), start, end: end - width };
  }
  const around = start < end && enclosing(inlineTokens(text), text, marker, start, end);
  if (around) return splitToken(text, around, start, end, marker);
  const inner = stripMarker(sel, marker);
  return {
    text: `${text.slice(0, start)}${marker}${inner}${marker}${text.slice(end)}`,
    start: start + n,
    end: start + n + inner.length,
  };
}

/** True when [start, end] lies in the text of an inline code span, where markers are literal. */
const inCode = (tokens: InlineToken[], start: number, end: number, marker: string): boolean =>
  tokens.some((t) => {
    const whole = start === t.at && end === t.at + t.text.length;
    return (
      (t.type === 'code' && t.at <= start && end <= t.at + t.text.length && !(whole && marker === '`')) ||
      (!!t.children && inCode(t.children, start, end, marker))
    );
  });

interface KeyContext {
  /** The editable element of the active line, the lines, the active row and cell (-1 outside a table). */
  el: MutableRefObject<HTMLElement | null>;
  lines: MutableRefObject<string[]>;
  active: MutableRefObject<number>;
  cell: MutableRefObject<number>;
  /** First line of the table selected for deletion, or -1. */
  sel: MutableRefObject<number>;
  /** Caret offsets in the editable element. */
  start: number;
  end: number;
  /** Looked up only for a formatting key, so no other keystroke classifies the doc. */
  info: (row: number) => LineInfo | undefined;
}

/**
 * A formatting shortcut on the active line (inside the cell on a table row, never across a
 * pipe, never before a block marker). Null when the key is not one; `edit` is null when the key
 * is taken but does nothing (code, a selected table, a selection beyond the line).
 * `len` stays selected afterwards.
 */
export function formatKey(
  e: Parameters<typeof formatMarker>[0] & { preventDefault: () => void },
  c: KeyContext,
): { edit: Edit | null; len: number } | null {
  const marker = formatMarker(e);
  if (!marker) return null;
  e.preventDefault();
  const row = c.active.current;
  const cell = c.cell.current;
  const info = c.info(row);
  const g = getSelection();
  const inRow = c.el.current?.contains(g?.anchorNode ?? null) && c.el.current.contains(g?.focusNode ?? null);
  if (!inRow || c.sel.current >= 0 || !info || info.kind === 'code' || info.kind === 'fence') {
    return { edit: null, len: 0 };
  }
  const line = c.lines.current[row] ?? '';
  const min = cell >= 0 ? 0 : info.marker;
  const text = cell >= 0 ? cellValue(line, cell) : line;
  const [from, to] = [Math.max(c.start, min), Math.max(c.end, min)];
  if (inCode(inlineTokens(text, min), from, to, marker)) return { edit: null, len: 0 };
  const out = toggleMarker(text, from, to, marker);
  const next = cell >= 0 ? setCell(line, cell, out.text) : out.text;
  const col = cell >= 0 ? cellColumn(next, cell, out.start) : out.start;
  const copy = c.lines.current.slice();
  copy[row] = next;
  // an empty pair must not turn the line into a rule, fence or list: refuse then
  const made = classify(copy)[row]?.kind;
  if (made !== info.kind && made !== 'p') return { edit: null, len: 0 };
  return { edit: { lines: copy, row, col }, len: out.end - out.start };
}

/** A Tab on a paragraph, heading, quote or blank line (lists, tables and code keep their own). */
export function tabLine(
  e: { shiftKey: boolean; preventDefault: () => void },
  lines: string[],
  row: number,
  info: LineInfo | undefined,
  start: number,
  end: number,
  apply: (edit: Edit, col: number) => void,
): void {
  if (!info || ['ul', 'ol', 'task', 'code', 'fence', 'table'].includes(info.kind)) return;
  e.preventDefault();
  const out = tabText(lines[row] ?? '', start, end, e.shiftKey, info.marker);
  if (!out) return;
  const copy = lines.slice();
  copy[row] = out.text;
  // removing the only space after a heading marker would turn the line into a paragraph
  if (classify(copy)[row]?.kind !== info.kind) return;
  apply({ lines: copy, row, col: out.offset }, start);
}
