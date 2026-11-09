import type { ChecklistItem } from './types';

const ITEM = /^(\s*[-*+]\s+\[)([ xX])(\]\s+)(.*)$/;
const FENCE = /^\s*(```|~~~)/;

/** Walks checklist lines outside code fences; `visit` gets the line number, match and item index. */
function scan(lines: string[], visit: (line: number, m: RegExpMatchArray, index: number) => void) {
  let fenced = false;
  let index = 0;
  lines.forEach((line, i) => {
    if (FENCE.test(line)) {
      fenced = !fenced;
      return;
    }
    if (fenced) return;
    const m = line.match(ITEM);
    if (m) visit(i, m, index++);
  });
}

export function parseChecklist(body: string): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  scan(body.split('\n'), (_line, m, index) => {
    items.push({ index, text: (m[4] ?? '').trim(), checked: m[2] !== ' ' });
  });
  return items;
}

/** Flips the nth `- [ ]` / `- [x]` item; returns the body unchanged if there is no such item. */
export function toggleChecklistItem(body: string, index: number): string {
  const lines = body.split('\n');
  scan(lines, (line, m, i) => {
    if (i === index) lines[line] = `${m[1]}${m[2] === ' ' ? 'x' : ' '}${m[3]}${m[4]}`;
  });
  return lines.join('\n');
}
