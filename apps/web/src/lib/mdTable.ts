/** Pure helpers for GFM pipe tables: reading rows and alignment, building tables from TSV. */

export type Align = 'left' | 'center' | 'right' | null;

export interface Cell {
  /** Trimmed text as written (pipes still escaped). */
  text: string;
  /** [from, to) of the trimmed text in the line; an empty cell is a caret spot. */
  from: number;
  to: number;
  /** Everything between the pipes around this cell, for mapping a caret to it. */
  lo: number;
  hi: number;
}

const ESCAPED = /\\\|/g;

/** The pipe positions that split a row (escaped pipes do not). */
function pipes(line: string): number[] {
  const found: number[] = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\') i++;
    else if (line[i] === '|') found.push(i);
  }
  return found;
}

export function splitRow(line: string): Cell[] {
  const bars = pipes(line);
  const starts = [0, ...bars.map((b) => b + 1)];
  const ends = [...bars, line.length];
  const keep = starts.map((_, i) => i);
  if (bars.length && !line.slice(0, ends[0]).trim()) keep.shift();
  const last = starts.length - 1;
  if (bars.length && keep.length > 1 && !line.slice(starts[last]).trim()) keep.pop();
  return keep.map((i) => {
    const lo = starts[i]!;
    const hi = ends[i]!;
    const raw = line.slice(lo, hi);
    const text = raw.trim();
    const from = lo + (raw.length - raw.trimStart().length);
    const spot = text ? from : lo + (raw.startsWith(' ') ? 1 : 0);
    return { text, from: spot, to: text ? from + text.length : spot, lo, hi };
  });
}

const SEP_CELL = /^:?-+:?$/;

/** Alignment per column when the line is a separator row, otherwise null. */
export function separatorAligns(line: string): Align[] | null {
  if (!line.includes('-') || !line.includes('|')) return null;
  const cells = splitRow(line);
  if (!cells.length || !cells.every((c) => SEP_CELL.test(c.text))) return null;
  return cells.map((c) => {
    const l = c.text.startsWith(':');
    const r = c.text.endsWith(':');
    return l && r ? 'center' : r ? 'right' : l ? 'left' : null;
  });
}

export interface TableSpan {
  start: number;
  /** Exclusive. */
  end: number;
  aligns: Align[];
}

/**
 * Tables among the lines. `plain[i]` says the line may take part (not code, not a heading,
 * not a list item); a table is a header row, a matching separator row and the pipe rows after.
 */
export function findTables(lines: string[], plain: boolean[]): TableSpan[] {
  const found: TableSpan[] = [];
  let i = 0;
  while (i < lines.length - 1) {
    const head = lines[i]!;
    const aligns =
      plain[i] && plain[i + 1] && head.includes('|') ? separatorAligns(lines[i + 1]!) : null;
    if (!aligns || splitRow(head).length !== aligns.length) {
      i++;
      continue;
    }
    let end = i + 2;
    while (end < lines.length && plain[end] && lines[end]!.trim() && lines[end]!.includes('|'))
      end++;
    found.push({ start: i, end, aligns });
    i = end;
  }
  return found;
}

/** The text of a cell as shown: escaped pipes read as pipes. */
export const cellShown = (text: string) => text.replace(ESCAPED, '|');

export const emptyRow = (columns: number) => `|${'  |'.repeat(columns)}`;
export const separatorRow = (columns: number) => `| ${Array(columns).fill('---').join(' | ')} |`;

/** Faint syntax of a table row: the pipes (and the dashes and colons of a separator). */
export function pipeRanges(line: string): [number, number][] {
  const sep = separatorAligns(line) !== null;
  const out: [number, number][] = [];
  if (sep) {
    for (let i = 0; i < line.length; i++) if (!/\s/.test(line[i]!)) out.push([i, i + 1]);
    return out;
  }
  for (const at of pipes(line)) out.push([at, at + 1]);
  return out;
}

export const escapeCell = (text: string) =>
  text.trim().replace(/\r|\n/g, ' ').replace(/\|/g, '\\|');

/** Spreadsheet text (rows by newline, cells by tab, 2+ rows and 2+ columns) as table lines, else null. */
export function tsvToTable(text: string): string[] | null {
  const rows = text
    .replace(/\r\n?/g, '\n')
    .replace(/\n+$/, '')
    .split('\n')
    .map((r) => r.split('\t'));
  const columns = Math.max(...rows.map((r) => r.length));
  if (rows.length < 2 || columns < 2) return null;
  const line = (r: string[]) =>
    `| ${Array.from({ length: columns }, (_, i) => escapeCell(r[i] ?? '')).join(' | ')} |`;
  return [line(rows[0]!), separatorRow(columns), ...rows.slice(1).map(line)];
}

/** `| a | b |` typed as a header row: two or more cells, pipes at both ends. */
export function looksLikeHeader(line: string): boolean {
  const t = line.trim();
  return (
    t.length > 2 &&
    t.startsWith('|') &&
    t.endsWith('|') &&
    !t.endsWith('\\|') &&
    splitRow(line).length >= 2
  );
}

/** Index of the cell a caret column falls in. */
export function cellIndexAt(line: string, col: number): number {
  const cells = splitRow(line);
  const i = cells.findIndex((c) => col >= c.lo && col <= c.hi);
  return i < 0 ? cells.length - 1 : i;
}

/** The text of cell `i` as edited: escapes undone. */
export const cellValue = (line: string, i: number) => cellShown(splitRow(line)[i]?.text ?? '');

/** Offset inside a cell's edited text for a column of the line. */
export function cellOffset(line: string, i: number, col: number): number {
  const c = splitRow(line)[i];
  if (!c) return 0;
  const k = Math.min(Math.max(col - c.from, 0), c.text.length);
  return cellShown(c.text.slice(0, k)).length;
}

/** The column of the line for an offset inside a cell's edited text. */
export function cellColumn(line: string, i: number, offset: number): number {
  const c = splitRow(line)[i];
  return c ? c.from + escapeCell(cellValue(line, i).slice(0, offset)).length : line.length;
}

/** The line with one cell's text replaced (escaped, kept on one line); a cell that did not change leaves the line as written. */
export function setCell(line: string, i: number, value: string): string {
  const text = escapeCell(value);
  const cells = splitRow(line);
  const c = cells[i];
  if (c) return c.text === text ? line : `${line.slice(0, c.lo)} ${text} ${line.slice(c.hi)}`;
  const base = line.trimEnd();
  let out = pipes(base).includes(base.length - 1) ? base : `${base} |`;
  for (let k = cells.length; k <= i; k++) out += k === i ? ` ${text} |` : '  |';
  return out;
}
