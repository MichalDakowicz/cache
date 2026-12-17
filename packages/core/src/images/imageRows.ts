import { isImageLine, parseImageLine } from './tokens';
import * as bodyBlocks from '../noteView/bodyBlocks';
type Row = bodyBlocks.Row;

/** A place to put images: a row and a character of its text. */
export interface Spot {
  id: number;
  offset: number;
}

/** A plain row holding an image's token line: drawn as the picture, never edited as text. */
export const isImageRow = (row: Row): boolean =>
  !row.check && !row.bullet && !row.ordered && isImageLine(row.text);

const emptyRow = (id: number): Row => ({
  id,
  check: false,
  bullet: false,
  ordered: null,
  done: false,
  level: 0,
  text: '',
});

/** An image at the end keeps an empty row under it to write in; saving drops it. */
export function withTail(rows: Row[], newId: bodyBlocks.NewId): Row[] {
  const last = rows[rows.length - 1];
  return last && isImageRow(last) ? [...rows, emptyRow(newId())] : rows;
}

const keyOf = (r: Row) =>
  isImageRow(r)
    ? `image:${parseImageLine(r.text)!.id}`
    : bodyBlocks.markdownPrefix(r, '1') + r.text;

/** The new text as rows, those that were there before keeping their ids, so they stay mounted. */
export function reparse(old: Row[], markdown: string, newId: bodyBlocks.NewId): Row[] {
  const known = new Map<string, number[]>();
  for (const r of old) known.set(keyOf(r), [...(known.get(keyOf(r)) ?? []), r.id]);
  return bodyBlocks.parseRows(markdown, newId).map((r) => ({
    ...r,
    id: known.get(keyOf(r))?.shift() ?? r.id,
  }));
}

/**
 * Token lines go on rows of their own at `at` (the end without one), splitting the row there. The
 * caret goes to what follows them. `added` are the image rows' ids.
 */
export function insertImageRows(
  rows: Row[],
  lines: string[],
  at: Spot | null,
  newId: bodyBlocks.NewId,
): bodyBlocks.Edit & { added: number[] } {
  let i = rows.findIndex((r) => r.id === at?.id);
  const offset = i < 0 ? Infinity : at!.offset;
  if (i < 0) i = rows.length - 1;
  const row = rows[i]!;
  const whole = isImageRow(row);
  const cut = whole ? row.text.length : Math.min(offset, row.text.length);
  const before = row.text.slice(0, cut);
  const after = row.text.slice(cut);
  const images = lines.map((text) => ({ ...emptyRow(newId()), text }));
  const head = before || bodyBlocks.markdownPrefix(row, '1') ? [{ ...row, text: before }] : [];
  const rest = rows.slice(i + 1);
  let tail: Row[] = [];
  if (after) tail = [{ ...row, id: head.length ? newId() : row.id, done: false, text: after }];
  else if (!rest[0] || isImageRow(rest[0])) tail = [emptyRow(newId())];
  return {
    rows: [...rows.slice(0, i), ...head, ...images, ...tail, ...rest],
    focus: { id: (tail[0] ?? rest[0]!).id, offset: 0 },
    added: images.map((r) => r.id),
  };
}

/**
 * Backspace at the start of a plain row right under an image: never merged into the image's line.
 * An empty row goes and the image stays; a row with text is left as it is (the same rows back).
 * Null when the row is not under an image, or is a list item (those end their list first).
 */
export function backspaceUnderImage(rows: Row[], id: number): Row[] | null {
  const i = rows.findIndex((r) => r.id === id);
  const row = rows[i];
  const above = rows[i - 1];
  if (!row || !above || !isImageRow(above) || row.check || row.bullet || row.ordered) return null;
  return row.text ? rows : rows.filter((r) => r !== row);
}
