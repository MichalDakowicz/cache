import { HR } from '../docs/docLines';

export interface CheckItem {
  text: string;
  done: boolean;
  level: number;
}

/** What a card shows, in the order it sits in the note. */
export type CardBlock =
  | { kind: 'text'; text: string }
  | { kind: 'rule' }
  | { kind: 'checks'; items: CheckItem[] }
  | { kind: 'code'; text: string };

const ITEM = /^([ \t]*)[-*+]\s+\[([ xX])\](?:\s+(.*))?$/;
const FENCE = /^\s*(```|~~~)/;
const MAX_LEVEL = 4;
const levelOf = (space: string) =>
  Math.min(MAX_LEVEL, Math.floor(space.replace(/\t/g, '  ').length / 2));

/** The body below the title as blocks: prose, rules, each run of checklist items, fenced code. */
export function cardBlocks(rest: string): CardBlock[] {
  const lines = rest.split('\n');
  const blocks: CardBlock[] = [];
  let prose: string[] = [];
  let items: CheckItem[] = [];

  const flushProse = () => {
    const text = prose
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (text) blocks.push({ kind: 'text', text });
    prose = [];
  };
  const flushItems = () => {
    if (items.length) blocks.push({ kind: 'checks', items });
    items = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const fence = FENCE.exec(line);
    const close = fence
      ? lines.findIndex(
          (l, j) => j > i && l.trim().startsWith(fence[1] ?? '') && !l.trim().slice(3),
        )
      : -1;
    if (close > i) {
      flushProse();
      flushItems();
      blocks.push({ kind: 'code', text: lines.slice(i + 1, close).join('\n') });
      i = close;
      continue;
    }
    const item = ITEM.exec(line);
    if (item) {
      flushProse();
      items.push({ text: item[3] ?? '', done: item[2] !== ' ', level: levelOf(item[1] ?? '') });
    } else if (HR.test(line)) {
      flushProse();
      flushItems();
      blocks.push({ kind: 'rule' });
    } else {
      if (line.trim()) flushItems();
      if (line.trim() || prose.length) prose.push(line);
    }
  }
  flushProse();
  flushItems();
  return blocks;
}
