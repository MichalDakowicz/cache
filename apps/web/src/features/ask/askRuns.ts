import { dropPending } from '@cache/core';
import { drive, settle, type Approval } from './askDrive';
import {
  allRuns,
  clearRuns,
  controllers,
  emit,
  getRun,
  putRun,
  removeRun,
  runKey,
  runsOf,
  type RunInit,
} from './askRunStore';
import { EMPTY_RESEARCH } from './researchSteps';
import { runOfView, type TurnView } from './turnViews';

export {
  FIND_KEY,
  runKey,
  runsOf,
  useRuns,
  useSettled,
  type Run,
  type RunInit,
  type RunState,
} from './askRunStore';

/**
 * The first position at or after `wanted` that is free for this question: a run of a different
 * question is never replaced, only the same question's (Try again).
 */
export function freePosition(chatId: string, wanted: number, question: string): number {
  let position = wanted;
  for (;;) {
    const there = getRun(runKey(chatId, position));
    if (!there || there.question === question) return position;
    position += 1;
  }
}

function begin(init: RunInit, approval?: Approval): void {
  const controller = new AbortController();
  controllers.set(init.key, controller);
  void drive(init.key, init, controller, approval);
}

/** Starts answering. A run already at this key (Try again) is replaced. */
export function startRun(init: RunInit): void {
  discardRun(init.key);
  putRun({
    key: init.key,
    chatId: init.chatId,
    position: init.position,
    mode: init.mode,
    question: init.question,
    model: init.settings.model || null,
    searched: null,
    sources: null,
    research: init.mode === 'research' ? EMPTY_RESEARCH : null,
    tools: [],
    calling: null,
    pending: null,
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
  begin(init);
}

/** A saved turn that is waiting becomes a live run here, so a decision can go on with it. */
const adopt = (chatId: string, view: TurnView): void => {
  if (!getRun(runKey(chatId, view.position))) putRun(runOfView(view, chatId));
};

/**
 * Allow once or Deny: the paused run goes on in a new request and keeps adding to the same
 * answer. A waiting turn from a reopened chat is adopted first.
 */
export function resumeRun(init: RunInit, approval: Approval, view: TurnView): void {
  if (init.chatId) adopt(init.chatId, view);
  const run = getRun(init.key);
  if (!run || run.state !== 'waiting' || run.pending?.id !== approval.id) return;
  putRun({
    ...run,
    state: 'running',
    pending: null,
    tools: run.tools.filter((s) => s.pendingId !== approval.id),
    calling: approval.allow ? { server: run.pending.server, tool: run.pending.tool } : null,
  });
  emit();
  begin(init, approval);
}

/** The waiting calls of a chat are dropped on the server and their runs end as stopped. */
async function denyRuns(chatId: string, keys: string[]): Promise<void> {
  await dropPending(chatId).catch(() => undefined);
  for (const key of keys) {
    const run = getRun(key);
    if (run?.state === 'waiting') await settle(key, run, 'stopped');
  }
}

/** A follow-up or Try again in a chat counts as Deny for any call it still waits on. */
export async function abandonWaiting(chatId: string, turns: TurnView[]): Promise<void> {
  const waiting = turns.filter((t) => t.state === 'waiting');
  if (!waiting.length) return;
  waiting.forEach((t) => adopt(chatId, t));
  await denyRuns(
    chatId,
    waiting.map((t) => runKey(chatId, t.position)),
  );
}

/** Stop keeps what has arrived and saves it; while waiting on a call, Stop is Deny. */
export function stopRun(key: string): void {
  const controller = controllers.get(key);
  if (controller) return controller.abort();
  const run = getRun(key);
  if (run?.state === 'waiting' && run.chatId) void denyRuns(run.chatId, [key]);
}

/** Stop on a waiting turn that came from the saved chat. */
export function stopWaitingTurn(chatId: string, view: TurnView): void {
  adopt(chatId, view);
  stopRun(runKey(chatId, view.position));
}

/** Throws the run away without saving anything. */
export function discardRun(key: string): void {
  const controller = controllers.get(key);
  controllers.delete(key);
  controller?.abort();
  if (removeRun(key)) emit();
}

export function discardChatRuns(chatId: string): void {
  runsOf(chatId).forEach((r) => discardRun(r.key));
}

/** Sign-out and wipes: none of the owner's text stays in memory. */
export function dropAllRuns(): void {
  allRuns().forEach((r) => discardRun(r.key));
  clearRuns();
  emit();
}
