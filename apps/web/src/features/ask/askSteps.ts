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
  icon?: 'close' | 'lock' | 'globe';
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
  /** Being written on this computer. */
  local?: boolean;
}

/** "Writing · model", and "· this computer" when the Ollama here is writing. */
export const writingText = (model: string, local: boolean): string =>
  `Writing · ${model}${local ? ' · this computer' : ''}`;

/** The live checklist above an answer: what was searched, what was read, and who is writing. */
export function stepsOf({
  searched,
  sources,
  writing,
  running,
  tools = [],
  local = false,
}: StepInput): Step[] {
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
  if (running && writing)
    steps.push({ key: 'write', kind: 'now', text: writingText(writing, local) });
  return steps;
}

/** "2 likely matches", with the meaning half named only when it answered. */
export function findHeader(count: number, meaning: boolean, local = false): string {
  const base = `${count} likely ${count === 1 ? 'match' : 'matches'}`;
  if (!meaning) return base;
  return `${base} · ${local ? 'by meaning, on this computer' : 'by meaning, not just words'}`;
}
