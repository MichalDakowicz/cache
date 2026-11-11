export interface DotenvEntry {
  type: 'entry';
  key: string;
  value: string;
  quote: '"' | "'" | '';
  exported: boolean;
  /** trailing `# comment`, without the marker */
  comment?: string;
  /** per-key override of the mask rule: true hides the value, false shows it */
  masked?: boolean;
}
export type DotenvLine = DotenvEntry | { type: 'comment'; text: string } | { type: 'blank' };

const ENTRY = /^\s*(export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s?(.*)$/;

function readQuoted(
  rest: string,
  quote: '"' | "'",
  lines: string[],
  at: number,
): { value: string; tail: string; next: number } | null {
  let text = rest.slice(1);
  let i = at;
  let acc = '';
  for (;;) {
    let out = '';
    for (let c = 0; c < text.length; c++) {
      const ch = text[c] as string;
      if (quote === '"' && ch === '\\' && c + 1 < text.length) {
        const n = text[++c] as string;
        out += n === 'n' ? '\n' : n === 'r' ? '\r' : n === 't' ? '\t' : n;
      } else if (ch === quote) {
        return { value: acc + out, tail: text.slice(c + 1), next: i };
      } else out += ch;
    }
    if (i + 1 >= lines.length) return null;
    acc += out + '\n';
    text = lines[++i] as string;
  }
}
function parseEntry(lines: string[], at: number): { line: DotenvLine; next: number } | null {
  const m = ENTRY.exec(lines[at] as string);
  if (!m) return null;
  const exported = Boolean(m[1]);
  const key = m[2] as string;
  const rest = (m[3] as string).trimStart();
  const q = rest[0];
  if (q === '"' || q === "'") {
    const r = readQuoted(rest, q, lines, at);
    if (r) {
      const c = /^\s*#\s?(.*)$/.exec(r.tail);
      const entry: DotenvEntry = { type: 'entry', key, value: r.value, quote: q, exported };
      if (c) entry.comment = (c[1] as string).trimEnd();
      return { line: entry, next: r.next };
    }
  }
  const hash = /\s#\s?/.exec(rest);
  const value = (hash ? rest.slice(0, hash.index) : rest).trim();
  const entry: DotenvEntry = { type: 'entry', key, value, quote: '', exported };
  if (hash) entry.comment = rest.slice(hash.index + hash[0].length).trimEnd();
  return { line: entry, next: at };
}

export function parseDotenv(text: string): DotenvLine[] {
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  const out: DotenvLine[] = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] as string;
    if (!raw.trim()) out.push({ type: 'blank' });
    else if (raw.trimStart().startsWith('#')) out.push({ type: 'comment', text: raw.trim() });
    else {
      const parsed = parseEntry(lines, i);
      if (parsed) {
        out.push(parsed.line);
        i = parsed.next;
      } else out.push({ type: 'comment', text: raw.trim() });
    }
  }
  return out;
}

function renderValue(e: DotenvEntry): string {
  const needsQuote = /[\s#"'\\]/.test(e.value) || e.value === '';
  const q = e.quote || (needsQuote && e.value !== '' ? '"' : '');
  if (q === '"') {
    const esc = e.value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
    return `"${esc.replace(/\r/g, '\\r')}"`;
  }
  return q === "'" ? `'${e.value}'` : e.value;
}

export function serializeDotenv(lines: DotenvLine[]): string {
  const out = lines.map((l) => {
    if (l.type === 'blank') return '';
    if (l.type === 'comment') return l.text;
    const base = `${l.exported ? 'export ' : ''}${l.key}=${renderValue(l)}`;
    return l.comment !== undefined ? `${base} # ${l.comment}` : base;
  });
  return out.length ? out.join('\n') + '\n' : '';
}
