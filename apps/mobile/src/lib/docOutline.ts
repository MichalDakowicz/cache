import { extractOutline, type OutlineItem } from '@cache/core';

/** The headings the Outline sheet lists; the button is not there when this is empty. */
export const outlineOf = (body: string): OutlineItem[] => extractOutline(body);

/** The heading the caret line is under (the last one at or above it), or -1. */
export function currentHeading(items: OutlineItem[], row: number): number {
  let at = -1;
  items.forEach((item, i) => {
    if (item.line <= row) at = i;
  });
  return at;
}

/**
 * Where a picked heading is now: the line its id moved to, when that line is still the same
 * heading; -1 when the doc changed under it (it is gone, or that line now says something else).
 */
export function headingRow(
  item: OutlineItem,
  id: number | undefined,
  ids: readonly number[],
  lines: readonly string[],
): number {
  const row = id === undefined ? -1 : ids.indexOf(id);
  if (row < 0) return -1;
  const now = extractOutline(lines.join('\n')).find((h) => h.line === row);
  return now?.text === item.text && now.level === item.level ? row : -1;
}
