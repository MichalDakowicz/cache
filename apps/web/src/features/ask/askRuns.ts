import { useSyncExternalStore } from 'react';
import {
  ApiError,
  askStream,
  deleteChat,
  keepQuestion,
  researchStream,
  saveTurn,
  type AskAbout,
  type AskErrorCode,
  type AskEvent,
  type AskHistoryTurn,
  type AskMode,
  type AskRequest,
} from '@cache/core';
import type { ChatSettings } from './chatSettings';
import { researchPatch, savedTurn } from './researchRun';
import { EMPTY_RESEARCH, type ResearchView } from './researchSteps';
import type { AnySource } from './sources';

export type RunState = 'running' | 'done' | 'stopped' | 'failed' | 'needs-server';

/**
 * One question being answered. Kept outside React so leaving the page does not stop it:
 * it finishes and saves into its chat.
 */
export interface Run {
  key: string;
  chatId: string | null;
  position: number;
  mode: AskMode;
  question: string;
  model: string | null;
  searched: number | null;
  /** Notes first, then (research) web pages, numbered in one sequence. */
  sources: AnySource[] | null;
  /** The web part of a research run; null for Ask and Find. */
  research: ResearchView | null;
  meaning: boolean;
  writing: string | null;
  thinking: string;
  thinkSeconds: number;
  answer: string;
  state: RunState;
  keptId: string | null;
  savedId: string | null;
}

export const FIND_KEY = 'find';
export const runKey = (chatId: string, position: number): string => `${chatId}:${position}`;

export interface RunInit {
  key: string;
  chatId: string | null;
  position: number;
  mode: AskMode;
  question: string;
  settings: ChatSettings;
  history: AskHistoryTurn[];
  about: AskAbout | undefined;
  /** The chat was made for this question: if the server is away it is not left empty. */
  fresh: boolean;
}

let runs = new Map<string, Run>();
let settled = 0;
const controllers = new Map<string, AbortController>();
const listeners = new Set<() => void>();

function emit(): void {
  runs = new Map(runs);
  listeners.forEach((l) => l());
}

function patch(key: string, change: Partial<Run>): void {
  const run = runs.get(key);
  if (run) {
    runs.set(key, { ...run, ...change });
    emit();
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const useRuns = (): ReadonlyMap<string, Run> => useSyncExternalStore(subscribe, () => runs);

/** Counts finished and saved runs, so lists such as Recent refresh once, not on every token. */
export const useSettled = (): number => useSyncExternalStore(subscribe, () => settled);

export const runsOf = (chatId: string): Run[] =>
  [...runs.values()].filter((r) => r.chatId === chatId);

/** The server cannot be reached: Ollama is down (503) or the request never arrived (status 0). */
const unreachable = (e: unknown): boolean =>
  e instanceof ApiError && (e.status === 503 || e.status === 0 || e.code === 'ollama_unreachable');

async function settle(key: string, init: RunInit, state: RunState): Promise<void> {
  const run = runs.get(key);
  if (!run) return;
  patch(key, { state, writing: null });
  if (init.mode !== 'find' && init.chatId) {
    try {
      const turn = await saveTurn(init.chatId, init.position, savedTurn(run, state));
      patch(key, { savedId: turn.id });
    } catch {
      // the answer stays on screen; the chat just does not have it yet
    }
  }
  settled += 1;
  emit();
}

async function keepForLater(key: string, init: RunInit): Promise<void> {
  const keptId = crypto.randomUUID();
  // the chat made for this question goes with it, unless a follow-up is already queued in it
  const alone = init.chatId !== null && runsOf(init.chatId).every((r) => r.key === key);
  const emptyChat = init.fresh && alone;
  keepQuestion({
    id: keptId,
    chatId: emptyChat ? null : init.chatId,
    q: init.question,
    mode: init.mode,
    ...(init.about && { about: init.about }),
    ...(init.mode === 'research' && { web: init.settings.web }),
    createdAt: new Date().toISOString(),
  });
  patch(key, { state: 'needs-server', keptId, writing: null });
  if (emptyChat && init.chatId) await deleteChat(init.chatId).catch(() => undefined);
  settled += 1;
  emit();
}

function requestOf(init: RunInit): AskRequest {
  return {
    mode: init.mode,
    q: init.question,
    ...(init.history.length && { history: init.history }),
    ...(init.settings.model && { model: init.settings.model }),
    contextK: init.settings.contextK,
    think: init.settings.think,
    ...(init.about && { about: init.about }),
    ...(init.mode === 'research' && { web: init.settings.web }),
  };
}

async function drive(key: string, init: RunInit, controller: AbortController): Promise<void> {
  let firstThink = 0;
  let lastThink = 0;
  let tokens = false;
  let events = 0;
  const ended: { end: Promise<void> | null } = { end: null };
  // a run thrown away or replaced at this key must not touch what replaced it
  const live = () => controllers.get(key) === controller;
  const failed = (code: AskErrorCode | 'network'): Promise<void> =>
    code === 'ollama_unreachable' && !tokens
      ? keepForLater(key, init)
      : settle(key, init, 'failed');
  const handle = (e: AskEvent): Promise<void> | null => {
    events += 1;
    if (e.t === 'searched') patch(key, { searched: e.total });
    else if (e.t === 'sources') patch(key, { sources: e.items, meaning: e.meaning });
    else if (e.t === 'writing') patch(key, { writing: e.model, model: e.model });
    else if (e.t === 'think') {
      const now = Date.now();
      firstThink ||= now;
      lastThink = now;
      tokens = true;
      patch(key, {
        thinking: (runs.get(key)?.thinking ?? '') + e.d,
        thinkSeconds: Math.max(1, Math.round((lastThink - firstThink) / 1000)),
      });
    } else if (e.t === 'token') {
      tokens = true;
      patch(key, { answer: (runs.get(key)?.answer ?? '') + e.d });
    } else if (e.t === 'done') return settle(key, init, 'done');
    else if (e.t === 'error') return failed(e.code);
    else {
      const run = runs.get(key);
      const change = run && researchPatch(run, e);
      if (change) patch(key, change);
    }
    return null;
  };
  // the first terminal event wins; a research run reports through a callback, Ask through a stream
  const feed = (event: AskEvent) => {
    if (!ended.end && live()) ended.end = handle(event);
  };
  try {
    const req = requestOf(init);
    if (init.mode === 'research') await researchStream(req, feed, controller.signal);
    else {
      for await (const event of askStream(req, controller.signal)) {
        feed(event);
        if (ended.end || !live()) break;
      }
    }
    if (!live()) return;
    if (ended.end) return await ended.end;
    await (controller.signal.aborted ? settle(key, init, 'stopped') : failed('server_error'));
  } catch (e) {
    if (!live()) return;
    // a stream that throws after its terminal event was handled has already settled the run
    if (ended.end) return await ended.end;
    if (controller.signal.aborted) await settle(key, init, 'stopped');
    else if (e instanceof ApiError && e.status === 0 && events > 0) await failed('network');
    else await failed(unreachable(e) ? 'ollama_unreachable' : 'network');
  } finally {
    if (controllers.get(key) === controller) controllers.delete(key);
  }
}

/**
 * The first position at or after `wanted` that is free for this question: a run of a different
 * question is never replaced, only the same question's (Try again).
 */
export function freePosition(chatId: string, wanted: number, question: string): number {
  let position = wanted;
  for (;;) {
    const there = runs.get(runKey(chatId, position));
    if (!there || there.question === question) return position;
    position += 1;
  }
}

/** Starts answering. A run already at this key (Try again) is replaced. */
export function startRun(init: RunInit): void {
  discardRun(init.key);
  runs.set(init.key, {
    key: init.key,
    chatId: init.chatId,
    position: init.position,
    mode: init.mode,
    question: init.question,
    model: init.settings.model || null,
    searched: null,
    sources: null,
    research: init.mode === 'research' ? EMPTY_RESEARCH : null,
    meaning: true,
    writing: null,
    thinking: '',
    thinkSeconds: 0,
    answer: '',
    state: 'running',
    keptId: null,
    savedId: null,
  });
  emit();
  const controller = new AbortController();
  controllers.set(init.key, controller);
  void drive(init.key, init, controller);
}

/** Stop keeps what has arrived and saves it. */
export function stopRun(key: string): void {
  controllers.get(key)?.abort();
}

/** Throws the run away without saving anything. */
export function discardRun(key: string): void {
  const controller = controllers.get(key);
  controllers.delete(key);
  controller?.abort();
  if (runs.delete(key)) emit();
}

export function discardChatRuns(chatId: string): void {
  runsOf(chatId).forEach((r) => discardRun(r.key));
}

/** Sign-out and wipes: none of the owner's text stays in memory. */
export function dropAllRuns(): void {
  [...runs.keys()].forEach(discardRun);
  runs = new Map();
  emit();
}
