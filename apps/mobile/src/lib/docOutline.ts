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
