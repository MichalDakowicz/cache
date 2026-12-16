import {
  IMAGE_LINE,
  stripImageTokens,
  unescapeCaption,
} from '../../../../supabase/functions/_shared/imageTokens';

export { stripImageTokens };

/** Where an image sits, the same in notes and docs. */
export type ImagePlace = 'text' | 'header' | 'attachment';

export interface ImageToken {
  id: string;
  place: ImagePlace;
  caption: string;
}

export interface FoundImage extends ImageToken {
  /** Index of the token's line in body.split('\n'). */
  line: number;
}

/** The token on this line, or null. Ids come back lowercase. */
export function parseImageLine(line: string): ImageToken | null {
  const m = IMAGE_LINE.exec(line);
  if (!m) return null;
  return {
    id: (m[2] ?? '').toLowerCase(),
    place: (m[3] as ImagePlace | undefined) ?? 'text',
    caption: unescapeCaption(m[1] ?? ''),
  };
}

export const isImageLine = (line: string): boolean => IMAGE_LINE.test(line);

/** One line; a caption's line breaks become spaces. */
export function serializeImageToken({ id, place, caption }: ImageToken): string {
  const text = caption.replace(/\r?\n/g, ' ').replace(/[\\\]]/g, (c) => `\\${c}`);
  const where = place === 'text' ? '' : ` "${place}"`;
  return `![${text}](cache-image:${id}${where})`;
}

/** Every token in the body, in line order. */
export function findImageTokens(body: string): FoundImage[] {
  if (!body.includes('cache-image:')) return [];
  const out: FoundImage[] = [];
  body.split('\n').forEach((line, i) => {
    const t = parseImageLine(line);
    if (t) out.push({ ...t, line: i });
  });
  return out;
}

/** The body without its token lines: what titles and card text are read from. */
export function dropImageLines(body: string): string {
  if (!body.includes('cache-image:')) return body;
  return body
    .split('\n')
    .filter((l) => !isImageLine(l))
    .join('\n');
}

/** Token lines turned into spaces of the same length, so offsets into the text still hold. */
export function maskImageLines(text: string): string {
  if (!text.includes('cache-image:')) return text;
  return text
    .split('\n')
    .map((l) => (isImageLine(l) ? ' '.repeat(l.length) : l))
    .join('\n');
}

function rewrite(body: string, id: string, fn: (t: ImageToken) => ImageToken | null): string {
  const key = id.toLowerCase();
  const out: string[] = [];
  for (const line of body.split('\n')) {
    const t = parseImageLine(line);
    if (!t || t.id !== key) {
      out.push(line);
      continue;
    }
    const next = fn(t);
    if (next) out.push(serializeImageToken(next));
  }
  return out.join('\n');
}

export const setImageCaption = (body: string, id: string, caption: string): string =>
  rewrite(body, id, (t) => ({ ...t, caption }));

export const removeImage = (body: string, id: string): string => rewrite(body, id, () => null);

/**
 * Moves an image to another place: headers gather at the top and attachments at the end, each in
 * their order with the moved one last; an image moved into the text keeps its line.
 */
export function setImagePlace(body: string, id: string, place: ImagePlace): string {
  const key = id.toLowerCase();
  const found = findImageTokens(body).find((t) => t.id === key);
  if (!found || found.place === place) return body;
  const headers: string[] = [];
  const attachments: string[] = [];
  const rest: string[] = [];
  const moved: string[] = [];
  for (const line of body.split('\n')) {
    const t = parseImageLine(line);
    if (t?.id === key) {
      const next = serializeImageToken({ ...t, place });
      if (place === 'text') rest.push(next);
      else moved.push(next);
    } else if (t?.place === 'header') headers.push(line);
    else if (t?.place === 'attachment') attachments.push(line);
    else rest.push(line);
  }
  const top = place === 'header' ? [...headers, ...moved] : headers;
  const end = place === 'attachment' ? [...attachments, ...moved] : attachments;
  return [...top, ...rest, ...end].join('\n');
}
