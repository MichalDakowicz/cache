import type { Tint } from '../notes/types';
import type { KeepEntry } from './centralDir';
import { extractTags } from '../notes/text';
import { KEEP_TINT } from './colors';
import { tagsFromLabels } from './labels';
import type { KeepNote } from './parseNote';

/**
 * A picture attached to a Keep note: where it sits in the zip, read by keepPictureReader when the
 * app adds it. Plain data, so it can be posted from a worker.
 */
export interface KeepImage {
  entry: KeepEntry;
  mime: string;
  /** The file's name in the zip. */
  name: string;
}

/** What one Keep note becomes in Cache: the columns a create carries, plus its preview line. */
export interface ImportNote {
  body: string;
  pinned: boolean;
  tint: Tint | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** "Title · first line" for the preview. */
  line: string;
  /** Its attached pictures that look importable, to read and add as header images. */
  images: KeepImage[];
}

const LINE_MAX = 120;
const MIN_MS = Date.UTC(2000, 0, 1);
const DAY_MS = 86_400_000;

const lines = (s: string) => s.replace(/\r\n?/g, '\n');
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const clip = (s: string) => (s.length > LINE_MAX ? `${s.slice(0, LINE_MAX - 1)}…` : s);

/** Keep's microseconds to an ISO string; a missing, garbled or absurd value is the import time. */
function instant(usec: number | null, now: Date): string {
  const ms = usec === null ? NaN : Math.floor(usec / 1000);
  return ms >= MIN_MS && ms <= now.getTime() + DAY_MS
    ? new Date(ms).toISOString()
    : now.toISOString();
}

const CLOSERS = ['```', '~~~', '```\n~~~'];

/** The tags on a last line of their own; an unclosed code fence would hide them, so it is closed first. */
function withTagLine(body: string, tags: string[]): string {
  const head = body.trimEnd();
  const line = tags.map((t) => `#${t}`).join(' ');
  const shows = (text: string) => tags.every((t) => extractTags(text).includes(t));
  const plain = `${head}\n${line}`;
  if (shows(plain)) return plain;
  return CLOSERS.map((c) => `${head}\n${c}\n${line}`).find(shows) ?? plain;
}

/** Null when there is nothing to import: no text and no picture. */
export function toImportNote(k: KeepNote, now: Date, images: KeepImage[] = []): ImportNote | null {
  const title = oneLine(k.title);
  const items = k.list
    .map((i) => ({ text: oneLine(i.text), checked: i.checked }))
    .filter((i) => i.text);
  const content = [
    lines(k.text),
    items.map((i) => `- [${i.checked ? 'x' : ' '}] ${i.text}`).join('\n'),
  ]
    .filter((p) => p.trim())
    .join('\n');
  if (!title && !content.trim() && !images.length) return null;
  const tags = tagsFromLabels(k.labels).filter((t) => !extractTags(content).includes(t));
  // an untitled note starts with a blank line, which is how Cache stores one
  let body = title ? (content ? `${title}\n${content}` : title) : content ? `\n${content}` : '';
  if (tags.length) body = withTagLine(body, tags);
  const first = oneLine(
    k.text.trim() ? (k.text.trim().split('\n')[0] ?? '') : (items[0]?.text ?? ''),
  );
  const updatedAt = instant(k.editedUsec, now);
  return {
    body,
    pinned: k.pinned,
    tint: KEEP_TINT[k.color] ?? null,
    archivedAt: k.archived ? updatedAt : null,
    createdAt: instant(k.createdUsec, now),
    updatedAt,
    line: clip(title && first ? `${title} · ${first}` : title || first),
    images,
  };
}
