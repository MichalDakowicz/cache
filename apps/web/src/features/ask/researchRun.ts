import type { AskEvent, TurnInput } from '@cache/core';
import type { Run, RunState } from './askRunStore';
import { EMPTY_RESEARCH, researchFacts } from './researchSteps';
import { noteSources, toolSources } from './sources';
import { fitSteps } from './toolSteps';

/** What a research event changes in the run; null for events that are not about the web. */
export function researchPatch(run: Run, e: AskEvent): Partial<Run> | null {
  const was = run.research ?? EMPTY_RESEARCH;
  switch (e.t) {
    case 'query':
      return { research: { ...was, queries: [...was.queries, e.q] } };
    case 'searchfail':
      return { research: { ...was, searchFailed: true } };
    case 'weboff':
      return { research: { ...was, webOff: true } };
    case 'awayweb':
      return { research: { ...was, webAway: true } };
    case 'awaytools':
      return { research: { ...was, toolsAway: true } };
    case 'reading':
      return { research: { ...was, reading: { total: e.total, hosts: e.hosts } } };
    case 'web':
      return {
        research: {
          ...was,
          read: {
            tried: e.tried,
            total: was.reading?.total ?? 0,
            count: e.items.length,
            hosts: [...new Set(e.items.map((s) => s.host))],
          },
        },
        // one number sequence: the notes the server numbered first, then the pages, then tools
        sources: [...noteSources(run.sources ?? []), ...e.items, ...toolSources(run.sources ?? [])],
      };
    default:
      return null;
  }
}

/** What a finished or stopped run saves into its chat: the text, the sources and the step facts. */
export function savedTurn(run: Run, state: RunState): TurnInput {
  const mode = run.mode === 'research' ? 'research' : 'ask';
  return {
    question: run.question,
    answer: run.answer,
    sources: run.sources ?? [],
    state: state === 'stopped' || state === 'failed' || state === 'waiting' ? state : 'done',
    fromNotes: noteSources(run.sources ?? []).length > 0,
    model: run.model,
    mode,
    ...(run.local && { local: true }),
    ...(run.tools.length && { tools: fitSteps(run.tools) }),
    ...(mode === 'research' && { research: researchFacts(run.research ?? EMPTY_RESEARCH) }),
  };
}
