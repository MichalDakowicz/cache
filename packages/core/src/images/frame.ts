import { startsWithBlock } from '../notes/text';
import { isImageLine, parseImageLine, serializeImageToken, type FoundImage } from './tokens';

/**
 * A body cut into what editors edit (`text`, in-text image lines included) and the header and
 * attachment token lines, which are drawn outside the editor and joined back on save.
 */
export interface ImageFrame {
  head: string[];
  text: string;
  attach: string[];
}

export function splitImages(body: string): ImageFrame {
  const head: string[] = [];
  const attach: string[] = [];
  const rest: string[] = [];
  for (const line of body.split('\n')) {
    const place = parseImageLine(line)?.place;
    if (place === 'header') head.push(line);
    else if (place === 'attachment') attach.push(line);
    else rest.push(line);
  }
  return { head, text: rest.join('\n'), attach };
}

export function joinImages({ head, text, attach }: ImageFrame): string {
  return [...head, ...(text ? [text] : []), ...attach].join('\n');
}

/** An image moved into the text lands at its top; in a note, under the title or untitled blank line. */
export function moveToTextTop(body: string, id: string, kind: 'note' | 'doc'): string {
  const key = id.toLowerCase();
  const token = body
    .split('\n')
    .map(parseImageLine)
    .find((t) => t?.id === key);
  if (!token || token.place === 'text') return body;
  const frame = splitImages(
    body
      .split('\n')
      .filter((l) => parseImageLine(l)?.id !== key)
      .join('\n'),
  );
  const lines = frame.text ? frame.text.split('\n') : [];
  const at = kind === 'note' && lines.length && !isImageLine(lines[0] ?? '') ? titleRows(lines) : 0;
  lines.splice(at, 0, serializeImageToken({ ...token, place: 'text' }));
  return joinImages({ ...frame, text: lines.join('\n') });
}

/** 1 when the note's first line is its title or the blank line that says it has none. */
const titleRows = (lines: string[]): number => (startsWithBlock(lines[0] ?? '') ? 0 : 1);

/** Puts a removed image's line back where it was, in a body that may have changed since. */
export function restoreImage(body: string, { line, ...token }: FoundImage): string {
  const lines = body ? body.split('\n') : [];
  lines.splice(Math.min(line, lines.length), 0, serializeImageToken(token));
  return lines.join('\n');
}
