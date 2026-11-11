import { readMinutes, wordCount } from '@cache/core';
import { savedLabel } from '../sync/refused';

const MINUTE = 60_000;

/** "edited just now", "edited 1h ago", "edited 3d ago", "edited 2w ago". */
export function editedShort(iso: string, now: number = Date.now()): string {
  const mins = Math.floor((now - new Date(iso).getTime()) / MINUTE);
  if (mins < 1) return 'edited just now';
  if (mins < 60) return `edited ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `edited ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `edited ${days}d ago`;
  if (days < 30) return `edited ${Math.floor(days / 7)}w ago`;
  if (days < 365) return `edited ${Math.floor(days / 30)}mo ago`;
  return `edited ${Math.floor(days / 365)}y ago`;
}

export const wordsLabel = (words: number) => `${words.toLocaleString('en-US')} words`;

/** `Doc · 1,284 words`, as the card badge reads. */
export const badgeLabel = (body: string) => `Doc · ${wordsLabel(wordCount(body))}`;

/** `#homelab · edited just now · 1,284 words · 6 min read`, as the top of the doc reads. */
export function topLine(
  tags: string[],
  editedAt: string,
  body: string,
  now?: number,
  refused = false,
  elsewhere = false,
): string {
  const words = wordCount(body);
  return [
    tags.map((t) => `#${t}`).join(' '),
    savedLabel(refused, editedShort(editedAt, now), elsewhere),
    wordsLabel(words),
    `${readMinutes(words)} min read`,
  ]
    .filter(Boolean)
    .join(' · ');
}
