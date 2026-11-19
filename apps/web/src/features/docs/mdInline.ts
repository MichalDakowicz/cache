export type InlineType =
  'text' | 'code' | 'bold' | 'italic' | 'strike' | 'link' | 'url' | 'wiki' | 'tag';

export interface InlineToken {
  type: InlineType;
  /** What is shown: the text without its delimiters. */
  text: string;
  /** Where `text` starts in the line, so a click can be mapped back. */
  at: number;
  /** [from, to) of the delimiters around `text`; empty for plain text, urls and tags. */
  open: [number, number];
  close: [number, number];
  /** The title inside [[ ]]. */
  target?: string;
  /** What bold, italic and strike hold when it has more than text (`***x***`, `~~**x**~~`). */
  children?: InlineToken[];
}

const RULES =
  /(`+)(.+?)\1|\*((?:[^*\s]|\*\*[^*]+?\*\*)(?:(?:[^*]|\*\*[^*]+?\*\*)*?(?:[^*\s]|\*\*[^*]+?\*\*))??)\*(?!\*)|(?<!\*)\*\*(?=\**[^*\s])(\S(?:.*?\S)??)\*\*(?!\*)|(?<![\p{L}\p{N}])_([^_\s](?:[^_]*[^_\s])?)_(?![\p{L}\p{N}])|~~(.+?)~~(?!~)|\[\[([^[\]\n]+?)\]\]|\[([^[\]\n]+)\]\(([^()\s]+)\)|(https?:\/\/[^\s<>)]+)|(?<![\p{L}\p{N}_&/#])(#[\p{L}\p{N}_][\p{L}\p{N}_-]*)/gu;

const DELIM: [number, InlineType, number][] = [
  [2, 'code', 0],
  [3, 'italic', 1],
  [4, 'bold', 2],
  [5, 'italic', 1],
  [6, 'strike', 2],
  [7, 'wiki', 2],
  [8, 'link', 1],
  [10, 'url', 0],
  [11, 'tag', 0],
];

const MAX_DEPTH = 8;
const NESTS: InlineType[] = ['bold', 'italic', 'strike'];

/** Splits one line of markdown into its inline pieces; text between pieces is kept as 'text'. */
export function inlineTokens(
  line: string,
  from = 0,
  to = line.length,
  depth = 0,
): InlineToken[] {
  const out: InlineToken[] = [];
  const text = (start: number, end: number) => {
    if (end > start) {
      out.push({
        type: 'text',
        text: line.slice(start, end),
        at: start,
        open: [start, start],
        close: [end, end],
      });
    }
  };
  let last = from;
  for (const m of line.slice(from, to).matchAll(RULES)) {
    const start = from + (m.index ?? 0);
    const end = start + m[0].length;
    const hit = DELIM.find(([group]) => m[group] !== undefined);
    if (!hit) continue;
    const [group, type, width] = hit;
    const inner = m[group] ?? '';
    const open = type === 'code' ? (m[1] ?? '').length : width;
    const token: InlineToken = {
      type,
      text: inner,
      at: start + open,
      open: [start, start + open],
      close: [start + open + inner.length, end],
    };
    if (type === 'wiki') token.target = inner.trim();
    if (depth < MAX_DEPTH && NESTS.includes(type)) {
      const inside = inlineTokens(line, token.at, token.at + inner.length, depth + 1);
      if (inside.some((t) => t.type !== 'text')) token.children = inside;
    }
    text(last, start);
    out.push(token);
    last = end;
  }
  text(last, to);
  return out;
}

/** Character ranges of the syntax to show faintly while a line is being edited. */
export function syntaxRanges(line: string, marker: number): [number, number][] {
  const ranges: [number, number][] = marker ? [[0, marker]] : [];
  const add = (tokens: InlineToken[]) => {
    for (const t of tokens) {
      if (t.open[1] > t.open[0]) ranges.push(t.open);
      if (t.children) add(t.children);
      if (t.close[1] > t.close[0]) ranges.push(t.close);
    }
  };
  add(inlineTokens(line, marker));
  return ranges;
}
