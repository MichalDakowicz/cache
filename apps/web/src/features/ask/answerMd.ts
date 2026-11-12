import { markerNumbers } from '@cache/core';

/** The drawn subset: paragraphs, lists, bold, inline code and [n] citations. Nothing is HTML. */
export type Inline =
  | { k: 'text'; s: string }
  | { k: 'strong'; items: Inline[] }
  | { k: 'code'; s: string }
  | { k: 'cite'; n: number };

export type Block =
  | { k: 'p'; inline: Inline[] }
  | { k: 'h'; inline: Inline[] }
  | { k: 'ul' | 'ol'; items: Inline[][] };

const TOKEN = /\*\*([^*\n]+)\*\*|`([^`\n]+)`|\[(\d{1,3}(?:\s*[,–-]\s*\d{1,3})*)\]/g;

/** Only numbers that are real sources become badges; a range with none stays as written. */
export function parseInline(text: string, valid: ReadonlySet<number>): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  const push = (s: string) => {
    if (!s) return;
    const last = out[out.length - 1];
    if (last?.k === 'text') last.s += s;
    else out.push({ k: 'text', s });
  };
  /** "[1, 2]" and "[1-3]" are one badge per number that is a source; a range with none stays as written, any other unknown marker is dropped. */
  const citeGroup = (whole: string, list: string) => {
    const known = markerNumbers(list).filter((n) => valid.has(n));
    if (!known.length) {
      // a range ("[0-9]") is plain text; any other unknown marker goes, with the space before it
      if (/[–-]/.test(list)) return push(whole);
      const last = out[out.length - 1];
      if (last?.k === 'text') last.s = last.s.trimEnd();
      return;
    }
    known.forEach((n) => out.push({ k: 'cite', n }));
  };
  for (const m of text.matchAll(TOKEN)) {
    const [whole, strong, code, cite] = m;
    push(text.slice(at, m.index));
    at = (m.index ?? 0) + whole.length;
    // bold can hold code and citations: **`docs/TASKS.md`** is bold code, not raw text
    if (strong !== undefined) out.push({ k: 'strong', items: parseInline(strong, valid) });
    else if (code !== undefined) out.push({ k: 'code', s: code });
    else citeGroup(whole, cite ?? '');
  }
  push(text.slice(at));
  return out;
}

const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBER = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^\s*(#{1,6})\s+(.*)$/;

export function parseAnswer(text: string, valid: ReadonlySet<number>): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ k: 'p', inline: parseInline(para.join(' '), valid) });
    para = [];
  };
  for (const line of text.split(/\r?\n/)) {
    const bullet = BULLET.exec(line);
    const number = bullet ? null : NUMBER.exec(line);
    const list = bullet ?? number;
    if (list) {
      flush();
      const kind = bullet ? 'ul' : 'ol';
      const last = blocks[blocks.length - 1];
      const item = parseInline(list[1] ?? '', valid);
      if (last && last.k === kind) last.items.push(item);
      else blocks.push({ k: kind, items: [item] });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      const text = parseInline(heading[2] ?? '', valid);
      // # to ### is the one heading size of an answer; deeper ones stay a bold line
      if ((heading[1] ?? '').length <= 3) blocks.push({ k: 'h', inline: text });
      else blocks.push({ k: 'p', inline: [{ k: 'strong', items: text }] });
    } else if (!line.trim()) flush();
    else para.push(line.trim());
  }
  flush();
  return blocks;
}
