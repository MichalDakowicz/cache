import { findImageTokens, type FoundImage, type ImagePlace } from '@cache/core';

const ORDER: Record<ImagePlace, number> = { header: 0, text: 1, attachment: 2 };

/** The viewer's order: headers, then the text, then attachments; `here` drops what it cannot show. */
export function viewerList(body: string, here: (id: string) => boolean = () => true): FoundImage[] {
  return findImageTokens(body)
    .filter((t) => here(t.id))
    .sort((a, b) => ORDER[a.place] - ORDER[b.place] || a.line - b.line);
}
