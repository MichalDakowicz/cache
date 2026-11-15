export interface LineMatch {
  /** Index of the line in the list that was searched. */
  line: number;
  /** Where the first match on that line starts and ends, in characters of the line. */
  start: number;
  end: number;
  /** The line around the match, short enough for a palette row. */
  snippet: string;
}

const BEFORE = 36;
const AFTER = 72;
const MAX_MATCHES = 30;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The line trimmed to a window around the match; cut ends are marked with an ellipsis. */
export function snippetAround(text: string, start: number, end: number): string {
  const from = Math.max(0, start - BEFORE);
  const to = Math.min(text.length, end + AFTER);
  const body = text.slice(from, to).replace(/\s+/g, ' ').trim();
  return `${from > 0 ? '…' : ''}${body}${to < text.length ? '…' : ''}`;
}

/**
 * Where the words are in the open note or doc: one match per line that has them, case-insensitive,
 * in reading order. This is not AI, so a note kept out of AI is searched like any other.
 */
export function findInLines(lines: string[], query: string): LineMatch[] {
  const q = query.trim();
  if (!q) return [];
  const re = new RegExp(escape(q), 'iu');
  const found: LineMatch[] = [];
  for (let line = 0; line < lines.length && found.length < MAX_MATCHES; line++) {
    const text = lines[line] ?? '';
    const m = re.exec(text);
    if (!m) continue;
    const start = m.index;
    const end = start + m[0].length;
    found.push({ line, start, end, snippet: snippetAround(text, start, end) });
  }
  return found;
}
