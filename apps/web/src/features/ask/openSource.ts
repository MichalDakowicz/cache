import type { Source } from '@cache/core';
import { openResult } from '../search/openResult';
import type { Section } from '../../lib/route';
import { tintRows } from '../../lib/tintRows';

const WAIT_MS = 3000;

/** Scrolls the opened doc to the cited section and tints it for a moment. */
function tintPassage(line: number, lines: number): void {
  const started = Date.now();
  const look = () => {
    const first = document.querySelector<HTMLElement>(`[data-row="${line}"]`);
    if (!first) {
      if (Date.now() - started < WAIT_MS) requestAnimationFrame(look);
      return;
    }
    const rows = Array.from({ length: lines }, (_, i) =>
      document.querySelector<HTMLElement>(`[data-row="${line + i}"]`),
    ).filter((r): r is HTMLElement => r !== null);
    tintRows(rows);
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
