import { classify, continuation } from './docLines';
import { headerEnter, slashTable } from './docTable';

/** The lines of a doc after an edit, and where the caret goes. */
export interface Edit {
  lines: string[];
  row: number;
  col: number;
}

const splice = (lines: string[], at: number, remove: number, ...add: string[]) => {
  const next = lines.slice();
  next.splice(at, remove, ...add);
  return next;
};

/** Enter: continues lists and quotes, closes a fence, keeps code indented. */
export function enter(lines: string[], row: number, col: number): Edit {
  const text = lines[row] ?? '';
  const info = classify(lines)[row]!;
  const before = text.slice(0, col);
  const after = text.slice(col);
  const next = (add: string[], caretRow: number, caretCol: number): Edit => ({
    lines: splice(lines, row, 1, ...add),
    row: row + caretRow,
    col: caretCol,
  });

  const started = slashTable(lines, row) ?? headerEnter(lines, row, col);
  if (started) return started;
  if (info.kind === 'code') {
    const indent = /^\s*/.exec(before)?.[0] ?? '';
    return next([before, indent + after], 1, indent.length);
  }
  if (info.kind === 'fence') {
    if (info.block !== row) return next([before, after], 1, 0);
    const fence = /```|~~~/.exec(text)![0];
    return next([before, '', ...(info.closed ? [] : [fence])], 1, 0);
  }
  const prefix = continuation(text, info);
  if (prefix !== null) {
    if (!text.slice(info.marker).trim()) {
      const outdented = info.level > 0 && info.kind !== 'quote';
      return next([outdented ? text.slice(2) : ''], 0, outdented ? col - 2 : 0);
    }
    return next([before, prefix + after], 1, prefix.length);
  }
  return next([before, after], 1, 0);
}

/** Backspace at the start of a line: drop its marker first, then join it to the line above. */
export function backspace(lines: string[], row: number): Edit | null {
  const text = lines[row] ?? '';
  const info = classify(lines)[row]!;
  if (info.marker && info.kind !== 'code') {
    return { lines: splice(lines, row, 1, text.slice(info.marker)), row, col: 0 };
  }
  if (row === 0) return null;
  // an image is never merged with: the caret goes onto it
  // (an empty line under it goes)
  if (classify(lines)[row - 1]!.kind === 'image') {
    return { lines: text ? lines : splice(lines, row, 1), row: row - 1, col: 0 };
  }
  const above = lines[row - 1] ?? '';
  if (classify(lines)[row - 1]!.kind === 'table') {
    return null;
  }
  if (!above.trim() && text) return { lines: splice(lines, row - 1, 1), row: row - 1, col: 0 };
  return { lines: splice(lines, row - 1, 2, above + text), row: row - 1, col: above.length };
}

/** Delete at the end of a line: pull the next line up. */
export function forwardDelete(lines: string[], row: number): Edit | null {
  if (row >= lines.length - 1) return null;
  const below = classify(lines)[row + 1]!.kind;
  if (below === 'table') return null;
  if (below === 'image') return { lines, row: row + 1, col: 0 };
  const text = lines[row] ?? '';
  return { lines: splice(lines, row, 2, text + (lines[row + 1] ?? '')), row, col: text.length };
}

/** Tab / Shift+Tab on a list item moves it one level; null when the line is not an item. */
export function shiftItem(lines: string[], row: number, col: number, out: boolean): Edit | null {
  const text = lines[row] ?? '';
  const info = classify(lines)[row]!;
  if (info.kind !== 'ul' && info.kind !== 'ol' && info.kind !== 'task') return null;
  if (out) {
    const cut = /^( {1,2}|\t)/.exec(text)?.[0].length ?? 0;
    return { lines: splice(lines, row, 1, text.slice(cut)), row, col: Math.max(0, col - cut) };
  }
  return { lines: splice(lines, row, 1, `  ${text}`), row, col: col + 2 };
}

/** Pasted text with line breaks becomes several lines, replacing the selection. */
export function pasteLines(
  lines: string[],
  row: number,
  start: number,
  end: number,
  pasted: string,
): Edit {
  const text = lines[row] ?? '';
  const parts = pasted.replace(/\r\n?/g, '\n').split('\n');
  const last = parts[parts.length - 1] ?? '';
  const added = parts.slice();
  added[0] = text.slice(0, start) + (added[0] ?? '');
  added[added.length - 1] = last + text.slice(end);
  return { lines: splice(lines, row, 1, ...added), row: row + parts.length - 1, col: last.length };
}

/** A line that came back from the browser holding line breaks (drop, spell-check) is split. */
export function splitBroken(lines: string[], row: number, col: number): Edit {
  const text = lines[row] ?? '';
  const parts = text.split('\n');
  return {
    lines: splice(lines, row, 1, ...parts),
    row: row + parts.length - 1,
    col: Math.min(col, parts[parts.length - 1]!.length),
  };
}

export function toggleTask(lines: string[], row: number): string[] {
  const text = lines[row] ?? '';
  const next = /\[ \]/.test(text) ? text.replace('[ ]', '[x]') : text.replace(/\[[xX]\]/, '[ ]');
  return splice(lines, row, 1, next);
}
