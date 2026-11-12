import type { Source } from '@cache/core';
import { openResult } from '../search/openResult';
import type { Section } from '../../lib/route';

const TINT = 'ask-passage';
const WAIT_MS = 3000;
const HOLD_MS = 2200;

/** Scrolls the opened doc to the cited section and tints it for a moment. */
function tintPassage(line: number, lines: number): void {
  const started = Date.now();
  const look = () => {
    const first = document.querySelector<HTMLElement>(`[data-row="${line}"]`);
    if (!first) {
      if (Date.now() - started < WAIT_MS) requestAnimationFrame(look);
      return;
    }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    first.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    const rows = Array.from({ length: lines }, (_, i) =>
      document.querySelector<HTMLElement>(`[data-row="${line + i}"]`),
    ).filter((r): r is HTMLElement => r !== null);
    rows.forEach((r) => r.classList.add(TINT));
    setTimeout(() => rows.forEach((r) => r.classList.remove(TINT)), HOLD_MS);
  };
  requestAnimationFrame(look);
}

/** A source opens where it lives: the note's sheet, or the doc at the cited section. */
export function openSource(source: Source, go: (section: Section) => void): void {
  openResult(source.kind, source.id, go);
  if (source.kind === 'doc' && source.line !== null) {
    tintPassage(source.line, Math.max(2, source.snippet.split('\n').length));
  }
}
