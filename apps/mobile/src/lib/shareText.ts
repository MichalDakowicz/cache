import {
  joinImages,
  linkHost,
  parseWorkspace,
  serializeImageToken,
  type ViewRow,
} from '@cache/core';
import { placeOfNewItem } from './newItemPlace';

/** What the share card starts with: the shared text, under the sender's title when it adds one. */
export function sharedText({ text, subject }: { text: string; subject: string }): string {
  const body = text.replace(/\r\n?/g, '\n').trim();
  const title = subject.replace(/\s+/g, ' ').trim();
  if (!title || body.includes(title)) return body;
  return body ? `${title}\n${body}` : title;
}

export interface ShareDraft {
  text: string;
  /** The owner changed it: a newer share may not take it away. */
  typed: boolean;
}

/**
 * A share that arrives while a card is open: it replaces an untouched card, and follows one the
 * owner typed on, as long as that still holds words or pictures.
 */
export function nextShare(current: ShareDraft, incoming: string, pictures = false): ShareDraft {
  if (!current.typed || (!pictures && !current.text.trim()))
    return { text: incoming, typed: false };
  return { text: [current.text, incoming].filter((t) => t.trim()).join('\n\n'), typed: true };
}

/** The note's body, the pictures as its header images over the text; null when there is nothing to save. */
export function shareBody(text: string, pictures: readonly string[] = []): string | null {
  const head = pictures.map((id) => serializeImageToken({ id, place: 'header', caption: '' }));
  const body = text.trim() ? text.trimEnd() : '';
  return joinImages({ head, text: body, attach: [] }) || null;
}

export const shareHost = (text: string): string | null => linkHost(text);

/** A shared note goes to the top of Main, whatever the app is showing (owner, 2026-12-21). */
export const shareNotePlace = (workspaces: ViewRow[]): { workspace_id?: string } =>
  placeOfNewItem(null, null, workspaces.map(parseWorkspace), []);

/**
 * What the share window draws. The card's text is held above this, so a lock in front of it keeps
 * what was shared.
 */
export function shareView(
  connected: boolean,
  phase: 'checking' | 'open' | 'locked',
): 'nothing' | 'lock' | 'card' {
  if (!connected || phase === 'checking') return 'nothing';
  return phase === 'locked' ? 'lock' : 'card';
}
