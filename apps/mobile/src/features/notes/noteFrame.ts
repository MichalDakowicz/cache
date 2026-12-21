import {
  bodyBlocks,
  insertImageRows,
  isImageLine,
  joinImages,
  joinNote,
  serializeImageToken,
  splitImages,
  splitNote,
  type ImageFrame,
} from '@cache/core';
import type { Anchor } from '../images/pickDestination';

/** The header and attachment lines of a body: drawn outside the editor, joined back on save. */
export type Outer = Pick<ImageFrame, 'head' | 'attach'>;

export const textLine = (id: string): string =>
  serializeImageToken({ id, place: 'text', caption: '' });

/** Title and text as one text. An image line is never read as a title, so it needs no blank line above. */
export function composeText(title: string, text: string): string {
  const bare = !title.trim() && isImageLine(text.split('\n')[0] ?? '');
  return bare ? text : joinNote(title, text);
}

/** The whole stored body from the outer lines, the title and the editor's text. */
export const composeBody = (outer: Outer, title: string, text: string): string =>
  joinImages({ ...outer, text: composeText(title, text) });

/** Header and attachment lines taken off first: only then is the first line of what is left the title. */
export function takeBody(body: string): Outer & { title: string; rest: string } {
  const { head, text, attach } = splitImages(body);
  return { head, attach, ...splitNote(text) };
}

/** A body as the editor writes it back (`roundTrip` is the rows' own read-and-write). */
export function canonicalBody(body: string, roundTrip: (rest: string) => string): string {
  const { head, attach, title, rest } = takeBody(body);
  return composeBody({ head, attach }, title, roundTrip(rest));
}

/**
 * Image lines added to a saved body, for a picture that arrives with no editor up: after the caret
 * `at` as the editor would put them (its relaunch is slower than the picture), else at the end.
 * With a caret, the whole body comes out normalised as the editor would write it back.
 */
export function addTextLines(body: string, lines: string[], at: Anchor | null = null): string {
  if (!at) {
    const { head, text, attach } = splitImages(body);
    return joinImages({ head, text: [text, ...lines].filter(Boolean).join('\n'), attach });
  }
  const { head, attach, title, rest } = takeBody(body);
  let n = 0;
  const newId = () => ++n;
  const rows = bodyBlocks.parseRows(rest, newId);
  const row = rows[at.row];
  const spot = row ? { id: row.id, offset: at.offset } : null;
  const next = insertImageRows(rows, lines, spot, newId).rows;
  return composeBody({ head, attach }, title, bodyBlocks.serializeRows(next));
}
