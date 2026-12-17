import {
  isImageLine,
  joinImages,
  joinNote,
  serializeImageToken,
  splitImages,
  splitNote,
  type ImageFrame,
} from '@cache/core';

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

/** Image lines added at the end of the text, for a picture that arrives after its note was closed. */
export function addTextLines(body: string, lines: string[]): string {
  const { head, text, attach } = splitImages(body);
  return joinImages({ head, text: [text, ...lines].filter(Boolean).join('\n'), attach });
}
