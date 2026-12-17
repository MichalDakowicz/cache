import { isImageLine } from '../../images/tokens';
import { HR } from '../../noteView/hr';
import { findTables } from './mdTable';

export type Kind =
  | 'blank'
  | 'p'
  | 'h'
  | 'ul'
  | 'ol'
  | 'task'
  | 'quote'
  | 'hr'
  | 'fence'
  | 'code'
  | 'table'
  | 'image';

export interface LineInfo {
  kind: Kind;
  /** Heading level (1-6); nesting level for list items (two spaces each). */
  level: number;
  /** Length of the block marker at the start of the line, including its space. */
  marker: number;
  done: boolean;
  /** Index of the opening fence of the code block this line belongs to, or -1. */
  block: number;
  /** An opening fence that has a closing one later on. */
  closed: boolean;
  /** Index of the first line of the table this line belongs to, or -1. */
  table: number;
}

const FENCE = /^\s{0,3}(```|~~~)/;
const HEADING = /^(#{1,6})\s+/;
const TASK = /^(\s*)[-*+]\s\[([ xX])\]\s/;
const UL = /^(\s*)[-*+]\s/;
const OL = /^(\s*)\d+[.)]\s/;
const QUOTE = /^>\s?/;
const level = (space: string) => Math.min(6, Math.floor(space.replace(/\t/g, '  ').length / 2));

function lineOf(text: string): Omit<LineInfo, 'block' | 'closed' | 'table'> {
  const base = { level: 0, marker: 0, done: false };
  if (!text.trim()) return { ...base, kind: 'blank' };
  if (isImageLine(text)) return { ...base, kind: 'image' };
  let m: RegExpExecArray | null;
  if ((m = HEADING.exec(text)))
    return { ...base, kind: 'h', level: m[1]!.length, marker: m[0].length };
  if (HR.test(text)) return { ...base, kind: 'hr' };
  if ((m = TASK.exec(text))) {
    return { kind: 'task', level: level(m[1]!), marker: m[0].length, done: m[2] !== ' ' };
  }
  if ((m = UL.exec(text))) return { ...base, kind: 'ul', level: level(m[1]!), marker: m[0].length };
  if ((m = OL.exec(text))) return { ...base, kind: 'ol', level: level(m[1]!), marker: m[0].length };
  if ((m = QUOTE.exec(text))) return { ...base, kind: 'quote', marker: m[0].length };
  return { ...base, kind: 'p' };
}

/** What each line of a markdown body is. Fences are tracked so code is never read as markdown. */
export function classify(lines: string[]): LineInfo[] {
  const out: LineInfo[] = [];
  let open = -1;
  let char = '';
  lines.forEach((text, i) => {
    const fence = FENCE.exec(text);
    const none = { level: 0, marker: 0, done: false };
    if (open >= 0) {
      const closes = fence?.[1] === char && /^\s{0,3}(```|~~~)\s*$/.test(text);
      out.push({ ...none, kind: closes ? 'fence' : 'code', block: open, closed: false, table: -1 });
      if (closes) {
        out[open] = { ...out[open]!, closed: true };
        open = -1;
      }
    } else if (fence) {
      open = i;
      char = fence[1]!;
      out.push({ ...none, kind: 'fence', block: i, closed: false, table: -1 });
    } else {
      out.push({ ...lineOf(text), block: -1, closed: false, table: -1 });
    }
  });
  const plain = out.map((i) => i.kind === 'p');
  for (const t of findTables(lines, plain)) {
    for (let i = t.start; i < t.end; i++) out[i] = { ...out[i]!, kind: 'table', table: t.start };
  }
  return out;
}

/** The marker an Enter on this line continues with, or null when the line is not a list or quote. */
export function continuation(text: string, info: LineInfo): string | null {
  const space = /^\s*/.exec(text)?.[0] ?? '';
  if (info.kind === 'task') return `${space}${/[-*+]/.exec(text)?.[0]} [ ] `;
  if (info.kind === 'ul') return text.slice(0, info.marker);
  if (info.kind === 'ol') {
    const n = Number(/\d+/.exec(text)?.[0]) + 1;
    return text.slice(0, info.marker).replace(/\d+/, String(n));
  }
  return info.kind === 'quote' ? text.slice(0, info.marker) : null;
}

export type Edge = 'first' | 'last' | 'only' | '';

/** Which lines are the first and last visible ones of their code block (fences show only while editing it). */
export function codeEdges(infos: LineInfo[], activeBlock: number): Edge[] {
  const edges: Edge[] = infos.map(() => '');
  const blocks = new Map<number, number[]>();
  infos.forEach((info, i) => {
    if (info.block < 0) return;
    if (info.kind === 'code' || info.block === activeBlock) {
      blocks.set(info.block, [...(blocks.get(info.block) ?? []), i]);
    }
  });
  for (const rows of blocks.values()) {
    const first = rows[0]!;
    const last = rows[rows.length - 1]!;
    edges[first] = first === last ? 'only' : 'first';
    if (first !== last) edges[last] = 'last';
  }
  return edges;
}
