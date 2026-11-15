import { useEffect, useRef } from 'react';
import type { LineMatch } from './findInLines';

/** What the open note or doc offers Ctrl F: its lines as they read, and a way to go to one. */
export interface OpenFinder {
  kind: 'note' | 'doc';
  /** One entry per line, in reading order; a match's `line` indexes this list. */
  lines: () => string[];
  /** Scrolls to the match, puts the caret on it and tints the line for a moment. */
  goto: (match: LineMatch) => void;
  /** The element holding the text, to tell whether a selection is inside it. */
  root: () => HTMLElement | null;
}

const open: OpenFinder[] = [];

/** The note or doc open now; a note sheet opened over a doc is the later one. */
/** On the page and showing: a page kept mounted but hidden is not open. */
const showing = (root: HTMLElement | null): boolean =>
  !!root?.isConnected && (root.checkVisibility?.() ?? true);

export const currentFinder = (): OpenFinder | null =>
  // a page that has left the screen is not open, whatever it forgot to say
  [...open].reverse().find((f) => showing(f.root())) ?? null;

export function registerFinder(finder: OpenFinder): () => void {
  open.push(finder);
  return () => {
    const at = open.indexOf(finder);
    if (at >= 0) open.splice(at, 1);
  };
}

/** A note sheet or doc page tells Ctrl F it is open, until it unmounts or starts closing (`active` false). */
export function useRegisterFinder(finder: OpenFinder, active = true): void {
  const latest = useRef(finder);
  latest.current = finder;
  useEffect(
    () =>
      active
        ? registerFinder({
            kind: latest.current.kind,
            lines: () => latest.current.lines(),
            goto: (m) => latest.current.goto(m),
            root: () => latest.current.root(),
          })
        : undefined,
    [active],
  );
}

const SEED_MAX = 200;

/** The query Ctrl F starts with: the first line of the selection, if there is one. */
export function seedFromSelection(selected: string): string {
  const line = selected.split(/\r?\n/).find((l) => l.trim()) ?? '';
  return line.trim().slice(0, SEED_MAX);
}

/** The text selected inside the open note or doc; empty when the selection is elsewhere. */
export function selectedIn(finder: OpenFinder): string {
  const sel = getSelection();
  const root = finder.root();
  if (!sel || sel.isCollapsed || !root || !sel.anchorNode || !root.contains(sel.anchorNode)) {
    return '';
  }
  return sel.toString();
}
