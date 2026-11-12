import type { Source } from '@cache/core';

export interface Step {
  kind: 'done' | 'now' | 'miss';
  text: string;
}

/** One item reads "Searched 1 note"; otherwise "Searched N notes and docs". */
export const searchedText = (n: number): string =>
  n === 1 ? 'Searched 1 note' : `Searched ${n} notes and docs`;

export const distinctItems = (sources: Source[]): number =>
  new Set(sources.map((s) => `${s.kind}:${s.id}`)).size;

interface StepInput {
  searched: number | null;
  sources: Source[] | null;
  writing: string | null;
  running: boolean;
}

/** The live checklist above an answer: what was searched, what was read, and who is writing. */
export function stepsOf({ searched, sources, writing, running }: StepInput): Step[] {
  const steps: Step[] = [];
  if (searched !== null) steps.push({ kind: 'done', text: searchedText(searched) });
  if (sources && sources.length) {
    steps.push({ kind: 'done', text: `Read ${distinctItems(sources)} that matched` });
  } else if (sources) steps.push({ kind: 'miss', text: 'Nothing in your notes matched' });
  if (running && writing) steps.push({ kind: 'now', text: `Writing · ${writing}` });
  return steps;
}

/** "2 likely matches", with the meaning half named only when it answered. */
export function findHeader(count: number, meaning: boolean): string {
  const base = `${count} likely ${count === 1 ? 'match' : 'matches'}`;
  return meaning ? `${base} · by meaning, not just words` : base;
}
