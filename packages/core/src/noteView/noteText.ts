import { deriveTitle, startsWithBlock } from '../notes/text';
import type { Note } from '../notes/types';
import { dropImageLines, isImageLine } from '../images/tokens';
import { cardPics, type CardPics } from './cardPics';
import type { SyncTable } from '../sync/types';
import { firstLink, hostOf, isOnlyLink } from './webLinks';
import { rowLink } from './linkPrivacy';
import { parseRows } from './bodyBlocks';
import { cardBlocks, type CardBlock } from './cardBlocks';
import { markers } from './orderedMarkers';

const LIST_LINE = /^\s*[-*+]\s+\[[ xX]\]\s/;
const FENCE = /```[^\n]*\n([\s\S]*?)\n?```/;

export interface CardParts extends CardPics {
  title: string | null;
  text: string;
  /** The body in note order: prose, rules, each checklist run, code. */
  blocks: CardBlock[];
  code: string | null;
  /** The first web link of the note, ready to open. */
  link: string | null;
  /** The link's page title may be asked for: it is outside code and not a private link. */
  askTitle: boolean;
}

/**
 * A body that starts with a blank line is untitled; otherwise its first line is the title, even
 * when it is the only line. Bodies that open with a list item or a code fence are untitled too.
 */
export function splitNote(body: string): { title: string; rest: string } {
  const lines = body.replace(/\s+$/, '').split('\n');
  const first = lines[0] ?? '';
  // an image line is never a title
  if (!first.trim() || startsWithBlock(first) || isImageLine(first)) {
    return { title: '', rest: body.trim() };
  }
  return { title: first.trim(), rest: lines.slice(1).join('\n').trim() };
}

/**
 * Title and body back into one text. Untitled text gets a blank first line only when its first
 * line is plain text, which would otherwise be read as the title; a list or code fence needs none.
 */
export function joinNote(title: string, rest: string): string {
  const t = title.trim();
  if (t) return rest ? `${t}\n${rest}` : t;
  if (!rest.trim()) return '';
  const first = rest.split('\n')[0] ?? '';
  return !first.trim() || startsWithBlock(first) ? rest : `\n${rest}`;
}

const LABEL_WORDS = 6;
const WIKI = /\[\[([^[\]\n]+?)\]\]/g;

/** What names a note that has no title: the first words of its body, list and heading marks left out. */
export function firstWords(body: string): string {
  for (const raw of dropImageLines(body).split('\n')) {
    const line = raw
      .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?)/, '')
      .replace(WIKI, '$1')
      .trim();
    if (!line || /^(```|~~~)/.test(line)) continue;
    const words = line.split(/\s+/);
    const head = words.slice(0, LABEL_WORDS).join(' ');
    return words.length > LABEL_WORDS ? `${head}…` : head;
  }
  return '';
}

/** The title if the note has one, otherwise the first words of the body. */
export function noteLabel(body: string): string {
  return splitNote(dropImageLines(body)).title || firstWords(body);
}

const ITEM_LINE = /^([ \t]*)[-*+]\s+\[[ xX]\]\s/;
const indentLevel = (space: string) =>
  Math.min(4, Math.floor(space.replace(/\t/g, '  ').length / 2));

/** Nesting level of each checklist item, in the order parseChecklist numbers them. */
export function checklistLevels(body: string): number[] {
  let fenced = false;
  const levels: number[] = [];
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    else if (!fenced) {
      const m = ITEM_LINE.exec(line);
      if (m) levels.push(indentLevel(m[1] ?? ''));
    }
  }
  return levels;
}

/** Card text shows bullets as dots and numbered or lettered lines with their number or letter. */
export function bulletLines(text: string): string {
  let id = 0;
  const rows = parseRows(text, () => ++id);
  const labels = markers(rows);
  return rows
    .map((row, i) => {
      const space = '\u00a0'.repeat(row.level * 4);
      if (row.bullet) return `${space}\u2022 ${row.text}`;
      return row.ordered ? `${space}${labels[i]}. ${row.text}` : row.text;
    })
    .join('\n');
}

export function linkHost(text: string): string | null {
  const link = firstLink(text);
  return link ? hostOf(link.url) : null;
}

export function cardParts(note: Pick<Note, 'body' | 'checklist'>): CardParts {
  const split = splitNote(dropImageLines(note.body));
  // a note of one titled line shows as plain text on the card, as one-line notes always have
  const lone = !!split.title && !split.rest;
  const title = lone ? '' : split.title;
  const rest = lone ? split.title : split.rest;
  const prose = rest
    .split('\n')
    .filter((line) => !LIST_LINE.test(line))
    .join('\n')
    .trim();
  const fence = FENCE.exec(prose);
  const plain = prose
    .replace(FENCE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const link = rowLink([title, plain].filter(Boolean).join('\n'), fence?.[1] ?? '');
  // a note that is only a link shows as the link row, not as the address twice
  const linkOnly = !!link && !(title && firstLink(title)) && isOnlyLink(plain);
  const text = linkOnly ? '' : plain;
  const blocks = cardBlocks(rest);
  return {
    ...cardPics(note.body),
    title: title || null,
    text,
    blocks: linkOnly ? blocks.filter((b) => b.kind !== 'text') : blocks,
    code: fence ? (fence[1] ?? '') : null,
    link: link?.url ?? null,
    askTitle: link?.ask ?? false,
  };
}

/** `- [ ] ` on every non-empty line; an empty body gets one starter line. */
export function toChecklist(body: string): string {
  if (!body.trim()) return '- [ ] ';
  return body
    .split('\n')
    .map((line) => (!line.trim() || LIST_LINE.test(line) ? line : `- [ ] ${line}`))
    .join('\n');
}

const DAY = 86_400_000;

/** "Today", "2d", "1w", "1mo", "1y" the way the cards show it. */
export function ageLabel(iso: string, now: number = Date.now()): string {
  const days = Math.floor((now - new Date(iso).getTime()) / DAY);
  if (days < 1) return 'Today';
  if (days < 7) return `${days}d`;
  if (days < 30) return `${Math.floor(days / 7)}w`;
  if (days < 365) return `${Math.floor(days / 30)}mo`;
  return `${Math.floor(days / 365)}y`;
}

export function editedLabel(iso: string, now: number = Date.now()): string {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return 'Edited just now';
  if (mins < 60) return `Edited ${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Edited ${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `Edited ${days} day${days === 1 ? '' : 's'} ago`;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function reminderLabel(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(at) - day(now)) / DAY);
  const time = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  if (diff === 0) return `Reminder · today ${time}`;
  if (diff === 1) return `Reminder · tomorrow ${time}`;
  const date = at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `Reminder · ${date} ${time}`;
}

/** The item's name as the app shows it elsewhere: a note without a title by its first words. */
export function itemTitle(table: SyncTable, body: string, rowTitle: string): string {
  if (table === 'notes') return noteLabel(body) || rowTitle || 'Note';
  return rowTitle || deriveTitle(body) || 'Doc';
}
