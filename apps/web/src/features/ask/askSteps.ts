import type { Source } from '@cache/core';
import { noteSources, type AnySource } from './sources';

export interface Step {
  /** Stable across updates, so a step keeps its place (and an open fold) while its text changes. */
  key: string;
  kind: 'done' | 'now' | 'miss';
  text: string;
  /** A done step that unfolds to these lines. */
  queries?: string[];
  /** A tool step: `before`, then `name` in mono, then `after`; `text` is the same as one string. */
  mono?: { before: string; name: string; after: string };
  /** A done tool step that unfolds to these mono lines (its arguments, then its result). */
  lines?: string[];
  /** Replaces the icon the kind would show. */
  icon?: 'close' | 'lock';
}

/** One item reads "Searched 1 note"; otherwise "Searched N notes and docs". */
export const searchedText = (n: number): string =>
  n === 1 ? 'Searched 1 note' : `Searched ${n} notes and docs`;

export const distinctItems = (sources: Source[]): number =>
  new Set(sources.map((s) => `${s.kind}:${s.id}`)).size;

interface StepInput {
  searched: number | null;
  sources: AnySource[] | null;
  writing: string | null;
  running: boolean;
  /** The tool steps, drawn after the reading and before who is writing. */
  tools?: Step[];
}

/** The live checklist above an answer: what was searched, what was read, and who is writing. */
export function stepsOf({ searched, sources, writing, running, tools = [] }: StepInput): Step[] {
  const steps: Step[] = [];
  if (searched !== null)
    steps.push({ key: 'searched', kind: 'done', text: searchedText(searched) });
  const notes = sources ? noteSources(sources) : null;
  if (notes && notes.length) {
    steps.push({ key: 'read', kind: 'done', text: `Read ${distinctItems(notes)} that matched` });
  } else if (notes) {
    steps.push({ key: 'read', kind: 'miss', text: 'Nothing in your notes matched' });
  }
  steps.push(...tools);
  if (running && writing) steps.push({ key: 'write', kind: 'now', text: `Writing · ${writing}` });
  return steps;
}

/** "2 likely matches", with the meaning half named only when it answered. */
export function findHeader(count: number, meaning: boolean): string {
  const base = `${count} likely ${count === 1 ? 'match' : 'matches'}`;
  return meaning ? `${base} · by meaning, not just words` : base;
}
