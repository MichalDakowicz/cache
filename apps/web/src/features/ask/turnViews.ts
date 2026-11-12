import type { AskHistoryTurn, Chat, Source, Turn } from '@cache/core';
import type { Run, RunState } from './askRuns';

/** One question and its answer as the thread draws it: saved on the server, or live in this tab. */
export interface TurnView {
  key: string;
  position: number;
  question: string;
  answer: string;
  sources: Source[];
  /** false until the server has told us what matched (a saved turn always knows). */
  sourcesKnown: boolean;
  fromNotes: boolean;
  state: RunState;
  searched: number | null;
  writing: string | null;
  thinking: string;
  thinkSeconds: number;
  keptId: string | null;
  model: string | null;
  savedId: string | null;
}

const fromTurn = (t: Turn): TurnView => ({
  key: `saved:${t.position}`,
  position: t.position,
  question: t.question,
  answer: t.answer,
  sources: t.sources,
  sourcesKnown: true,
  fromNotes: t.fromNotes,
  state: t.state,
  searched: null,
  writing: null,
  thinking: '',
  thinkSeconds: 0,
  keptId: null,
  model: t.model,
  savedId: t.id,
});

const fromRun = (r: Run): TurnView => ({
  key: r.key,
  position: r.position,
  question: r.question,
  answer: r.answer,
  sources: r.sources ?? [],
  sourcesKnown: r.sources !== null,
  fromNotes: (r.sources?.length ?? 0) > 0,
  state: r.state,
  searched: r.searched,
  writing: r.writing,
  thinking: r.thinking,
  thinkSeconds: r.thinkSeconds,
  keptId: r.keptId,
  model: r.model,
  savedId: r.savedId,
});

/** Saved turns with this tab's live ones laid over them; a run at a position replaces it. */
export function mergeTurns(chat: Chat | null, runs: Run[]): TurnView[] {
  const byPosition = new Map<number, TurnView>();
  for (const t of chat?.turns ?? []) byPosition.set(t.position, fromTurn(t));
  for (const r of runs) byPosition.set(r.position, fromRun(r));
  return [...byPosition.values()].sort((a, b) => a.position - b.position);
}

const MAX_HISTORY = 6;
const MAX_ANSWER = 8000;
const MAX_TOTAL_BYTES = 80_000;
const encoder = new TextEncoder();

/**
 * What the model is told of the turns before `position`: at most 6, long answers trimmed, and
 * at most 80,000 UTF-8 bytes in all (the oldest turns go first).
 */
export function historyBefore(turns: TurnView[], position: number): AskHistoryTurn[] {
  const kept = turns
    .filter((t) => t.position < position && t.state !== 'needs-server' && t.answer.trim())
    .slice(-MAX_HISTORY)
    .map((t) => ({ q: t.question, a: t.answer.slice(0, MAX_ANSWER) }));
  const bytes = (t: AskHistoryTurn) => encoder.encode(t.q).length + encoder.encode(t.a).length;
  let total = kept.reduce((n, t) => n + bytes(t), 0);
  while (kept.length > 1 && total > MAX_TOTAL_BYTES) {
    const oldest = kept.shift();
    if (oldest) total -= bytes(oldest);
  }
  return kept;
}

export function nextPosition(turns: TurnView[]): number {
  const last = turns[turns.length - 1];
  return last ? last.position + 1 : 0;
}

/** The core Turn shape, for the Save button and Copy. */
export function toTurn(v: TurnView): Turn {
  return {
    id: v.savedId ?? '',
    position: v.position,
    question: v.question,
    answer: v.answer,
    sources: v.sources,
    state: v.state === 'stopped' || v.state === 'failed' ? v.state : 'done',
    fromNotes: v.fromNotes,
    model: v.model,
    createdAt: '',
  };
}
