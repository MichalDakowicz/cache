import type { MutableRefObject } from 'react';
import {
  tabText,
  toggleMarker,
  cellColumn,
  cellValue,
  setCell,
  type DocEdit,
  classify,
  type LineInfo,
  inlineTokens,
  type InlineToken,
} from '@cache/core';
import { isMacPlatform } from '../../lib/shortcutLabel';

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
): { edit: DocEdit | null; len: number } | null {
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
  apply: (edit: DocEdit, col: number) => void,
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
