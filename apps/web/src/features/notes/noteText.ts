import type { Note } from '@cache/core';
import { parseRows } from './bodyBlocks';
import { markers } from './orderedMarkers';

const LIST_LINE = /^\s*[-*+]\s+\[[ xX]\]\s/;
const URL_RE = /\bhttps?:\/\/[^\s)]+/i;
const BARE_URL = /^https?:\/\/\S+$/i;
const FENCE = /```[^\n]*\n([\s\S]*?)\n?```/;

export interface CardParts {
  title: string | null;
  text: string;
  code: string | null;
  link: string | null;
}

/** The first line is the title, unless the note is a single line or opens with a list item. */
export function splitNote(body: string): { title: string; rest: string } {
  const lines = body.replace(/\s+$/, '').split('\n');
  const first = lines[0] ?? '';
  if (lines.length < 2 || LIST_LINE.test(first) || first.startsWith('```')) {
    return { title: '', rest: body.trim() };
  }
  return { title: first.trim(), rest: lines.slice(1).join('\n').trim() };
}

/** The sheet always has a title: a note of one plain line shows that line as its title. */
export function splitForSheet(body: string): { title: string; rest: string } {
  const text = body.trim();
  if (text && !text.includes('\n') && !LIST_LINE.test(text) && !text.startsWith('```')) {
    return { title: text, rest: '' };
  }
  return splitNote(body);
}

export function joinNote(title: string, rest: string): string {
  const t = title.trim();
  return t ? (rest ? `${t}\n${rest}` : t) : rest;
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
  const url = URL_RE.exec(text)?.[0];
  if (!url) return null;
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function cardParts(note: Pick<Note, 'body' | 'checklist'>): CardParts {
  const { title, rest } = splitNote(note.body);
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
  const link = linkHost(plain);
  // a note that is only a link shows as the link row, not as the address twice
  const text = link && BARE_URL.test(plain) ? '' : plain;
  return {
    title: title || null,
    text,
    code: fence ? (fence[1] ?? '') : null,
    link,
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
