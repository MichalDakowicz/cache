import { webLinks } from '@cache/core';
import { wikilinkRanges } from './wikiText';

interface HighlightApi {
  highlights?: { set(name: string, h: unknown): void; delete(name: string): void };
}

/** Underlines [[links]] in the rows without changing the editable DOM (CSS custom highlight). */
export function paintWikilinks(root: HTMLElement | null): void {
  const api = (globalThis as { CSS?: HighlightApi }).CSS;
  const Highlight = (globalThis as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  if (!api?.highlights || !Highlight) return;
  const ranges: Range[] = [];
  root?.querySelectorAll<HTMLElement>('.rt').forEach((row) => {
    const node = row.firstChild;
    if (node?.nodeType !== Node.TEXT_NODE) return;
    const text = node.textContent ?? '';
    // web links share the wikilink underline
    const spans: [number, number][] = [
      ...wikilinkRanges(text),
      ...webLinks.findLinks(text).map((l): [number, number] => [l.start, l.end]),
    ];
    for (const [from, to] of spans) {
      const range = document.createRange();
      range.setStart(node, from);
      range.setEnd(node, to);
      ranges.push(range);
    }
  });
  if (ranges.length) api.highlights.set('wikilink', new Highlight(...ranges));
  else api.highlights.delete('wikilink');
}

export function clearWikilinks(): void {
  (globalThis as { CSS?: HighlightApi }).CSS?.highlights?.delete('wikilink');
}
