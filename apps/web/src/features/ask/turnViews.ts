import type { AskHistoryTurn, Chat, ToolStep, Turn } from '@cache/core';
import { runKey, type Run, type RunState } from './askRunStore';
import { EMPTY_RESEARCH, viewFromFacts, type ResearchView } from './researchSteps';
import { noteSources, type AnySource } from './sources';
import { denyPending, pendingOf, type PendingCall } from './toolSteps';

/** One question and its answer as the thread draws it: saved on the server, or live in this tab. */
export interface TurnView {
  key: string;
  position: number;
  question: string;
  answer: string;
  mode: 'ask' | 'research';
  sources: AnySource[];
  /** The web part of a research turn; null for Ask. */
  research: ResearchView | null;
  /** The tool calls so far, in order. */
  tools: ToolStep[];
  /** The tool being called right now. */
  calling: { server: string; tool: string } | null;
  /** The call the turn waits on (state `waiting`): the approval card shows it. */
  pending: PendingCall | null;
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
  /** Answered on this computer. */
  local: boolean;
}

/**
 * A saved turn. One that is `waiting` is only still waiting when its call is among the pending
 * ones (`live`, once known): without it the call was answered or dropped, and the turn reads as
 * stopped with the call denied.
 */
function fromTurn(t: Turn, live: ReadonlySet<string> | null): TurnView {
  const call = t.state === 'waiting' ? pendingOf(t.tools ?? []) : null;
  const gone = t.state === 'waiting' && (!call || (live !== null && !live.has(call.id)));
  const tools = t.tools ?? [];
  return {
    key: `saved:${t.position}`,
    position: t.position,
    question: t.question,
    answer: t.answer,
    mode: t.mode,
    sources: t.sources,
    research:
      t.mode === 'research'
        ? t.research
          ? viewFromFacts(t.research, t.state === 'done')
          : EMPTY_RESEARCH
        : null,
    tools: gone ? denyPending(tools) : tools,
    calling: null,
    pending: gone ? null : call,
    sourcesKnown: true,
    fromNotes: t.fromNotes,
    state: gone ? 'stopped' : t.state,
    searched: null,
    writing: null,
    thinking: '',
    thinkSeconds: 0,
    keptId: null,
    model: t.model,
    savedId: t.id,
    local: t.local,
  };
}

const fromRun = (r: Run): TurnView => ({
  key: r.key,
  position: r.position,
  question: r.question,
  answer: r.answer,
  mode: r.mode === 'research' ? 'research' : 'ask',
  sources: r.sources ?? [],
  research: r.mode === 'research' ? (r.research ?? EMPTY_RESEARCH) : null,
  tools: r.tools,
  calling: r.calling,
  pending: r.pending,
  sourcesKnown: r.sources !== null,
  fromNotes: noteSources(r.sources ?? []).length > 0,
  state: r.state,
  searched: r.searched,
  writing: r.writing,
  thinking: r.thinking,
  thinkSeconds: r.thinkSeconds,
  keptId: r.keptId,
  model: r.model,
  savedId: r.savedId,
  local: r.local,
});

/** Saved turns with this tab's live ones laid over them; a run at a position replaces it. */
export function mergeTurns(
  chat: Chat | null,
  runs: Run[],
  live: ReadonlySet<string> | null = null,
): TurnView[] {
  const byPosition = new Map<number, TurnView>();
  for (const t of chat?.turns ?? []) byPosition.set(t.position, fromTurn(t, live));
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
    mode: v.mode,
    research: null,
    tools: v.tools.length ? v.tools : null,
    state: v.state === 'stopped' || v.state === 'failed' ? v.state : 'done',
    fromNotes: v.fromNotes,
    model: v.model,
    local: v.local,
    createdAt: '',
  };
}

/** The live run a saved turn becomes when a decision goes on with it. */
export const runOfView = (v: TurnView, chatId: string): Run => ({
  key: runKey(chatId, v.position),
  chatId,
  position: v.position,
  mode: v.mode,
  question: v.question,
  model: v.model,
  searched: null,
  sources: v.sources,
  research: v.research,
  tools: v.tools,
  calling: null,
  pending: v.pending,
  meaning: true,
  writing: null,
  thinking: '',
  thinkSeconds: 0,
  answer: v.answer,
  state: v.state,
  keptId: null,
  savedId: v.savedId,
  local: v.local,
});
