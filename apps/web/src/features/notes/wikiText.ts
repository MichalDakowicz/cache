/** True when the two characters before the caret are `[[`, which opens the note picker. */
export function opensWikilink(text: string, offset: number): boolean {
  return text.slice(0, offset).endsWith('[[');
}

/** Puts `[[title]]` at the caret, replacing a `[[` typed just before it. */
export function insertWikilink(
  text: string,
  offset: number,
  title: string,
): { text: string; offset: number } {
  const start = opensWikilink(text, offset) ? offset - 2 : offset;
  const link = `[[${title}]]`;
  return { text: text.slice(0, start) + link + text.slice(offset), offset: start + link.length };
}

const LINK = /\[\[([^[\]\n]+?)\]\]/g;

export interface Piece {
  text: string;
  /** The note title when this piece is a [[link]]. */
  link?: string;
}

/** Splits text into plain pieces and [[links]] so the card can underline the links. */
export function splitWikilinks(text: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: text.slice(last, at) });
    out.push({ text: (m[1] ?? '').trim(), link: (m[1] ?? '').trim() });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Character ranges of every [[link]] in a row's text, for the highlight. */
export function wikilinkRanges(text: string): [number, number][] {
  return [...text.matchAll(LINK)].map((m) => [m.index ?? 0, (m.index ?? 0) + m[0].length]);
}

/** The title of the [[link]] the offset sits strictly inside, if any; its edges do not count. */
export function linkAt(text: string, offset: number): string | null {
  for (const m of text.matchAll(LINK)) {
    const at = m.index ?? 0;
    if (offset > at && offset < at + m[0].length) return (m[1] ?? '').trim();
  }
  return null;
}
