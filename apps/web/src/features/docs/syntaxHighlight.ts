import { pipeRanges } from '../../lib/mdTable';
import { syntaxRanges } from './mdInline';

interface HighlightApi {
  highlights?: { set(name: string, h: unknown): void; delete(name: string): void };
}

const NAME = 'md-syntax';
const api = () => (globalThis as { CSS?: HighlightApi }).CSS;

/**
 * Makes the markdown syntax of the line being edited faint, without touching the editable DOM
 * (CSS custom highlight). A negative marker length means: the whole line is syntax (a fence).
 */
export function paintSyntax(row: HTMLElement, marker: number, table = false): void {
  const Highlight = (globalThis as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  const node = row.firstChild;
  if (!api()?.highlights || !Highlight || node?.nodeType !== Node.TEXT_NODE) return clearSyntax();
  const text = node.textContent ?? '';
  const ranges = (
    marker < 0 ? [[0, text.length]] : table ? pipeRanges(text) : syntaxRanges(text, marker)
  ).map(([from, to]) => {
    const range = document.createRange();
    range.setStart(node, from!);
    range.setEnd(node, to!);
    return range;
  });
  if (ranges.length) api()!.highlights!.set(NAME, new Highlight(...ranges));
  else clearSyntax();
}

export function clearSyntax(): void {
  api()?.highlights?.delete(NAME);
}
