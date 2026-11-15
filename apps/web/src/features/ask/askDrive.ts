import {
  aiLocalEpoch,
  ApiError,
  askStream,
  deleteChat,
  dropPendingTurn,
  keepQuestion,
  persistTurn,
  researchStream,
  saveTurn,
  toolsForRequest,
  type AskErrorCode,
  type AskEvent,
  type AskRequest,
} from '@cache/core';
import { secretsSession } from '../lock/secretsSession';
import { driveLocal } from './askLocalDrive';
import { localReady } from './localAi';
import {
  controllers,
  emit,
  getRun,
  markChatStale,
  markSettled,
  patch,
  removeRun,
  runsOf,
  type RunInit,
  type RunState,
} from './askRunStore';
import { pushPendingNow } from './pushPending';
import { researchPatch, savedTurn } from './researchRun';
import { denyPending, toolPatch } from './toolSteps';

export interface Approval {
  id: string;
  allow: boolean;
}

/** The server cannot be reached: Ollama is down (503) or the request never arrived (status 0). */
const unreachable = (e: unknown): boolean =>
  e instanceof ApiError && (e.status === 503 || e.status === 0 || e.code === 'ollama_unreachable');

/** A run that ends without an answer to a call it waited on counts that call as denied. */
export async function settle(
  key: string,
  init: Pick<RunInit, 'chatId' | 'position' | 'mode' | 'retryOf'>,
  state: RunState,
  /** The wipe epoch the run started in; a later one means its text must not be stored. */
  epoch: number = aiLocalEpoch(),
): Promise<void> {
  const run = getRun(key);
  if (!run) return;
  patch(key, {
    state,
    writing: null,
    calling: null,
    ...(state !== 'waiting' && { pending: null, tools: denyPending(run.tools) }),
  });
  const now = getRun(key);
  if (now && init.mode !== 'find' && init.chatId) {
    try {
      const input = savedTurn(now, state);
      const turn = await persistTurn(init.chatId, init.position, input, saveTurn, {
        retryOf: init.retryOf ?? now.savedId ?? undefined,
        epoch,
      });
      patch(key, { savedId: turn.id });
      if (input.local) pushPendingNow();
    } catch {
      // the answer stays on screen; the chat just does not have it yet
    }
  }
  markSettled();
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
  markSettled();
  emit();
}

export type Picked = { tools: { id: string; token?: string }[]; skipped: string[] };
const NO_TOOLS: Picked = { tools: [], skipped: [] };

/** The run ends without a save: the turn as saved elsewhere wins, so the chat is read again. */
export function discardForReread(key: string, chatId: string): void {
  if (removeRun(key)) emit();
  markChatStale(chatId);
  markSettled();
}

/** Tools go with Ask and Research in a chat; Find never sends them. */
const toolIds = (init: RunInit): string[] =>
  init.mode !== 'find' && init.chatId ? init.settings.tools : [];

/** The servers this request carries; one whose token cannot be opened (secrets locked) is skipped. */
export async function pickTools(init: RunInit): Promise<Picked> {
  const ids = toolIds(init);
  return ids.length ? toolsForRequest(ids, secretsSession()) : NO_TOOLS;
}

/** The grey "Skipped <server>" step, once per server however many requests the run makes. */
export function addSkipped(key: string, names: string[]): void {
  const run = getRun(key);
  if (!run) return;
  const fresh = names.filter(
    (n) => !run.tools.some((s) => s.state === 'skipped' && s.server === n),
  );
  if (!fresh.length) return;
  const steps = fresh.map((server) => ({ server, tool: '', args: {}, state: 'skipped' as const }));
  patch(key, { tools: [...run.tools, ...steps] });
}

/** A decision on a paused call is only mode, question, chat, the decision and the tools. */
function requestOf(init: RunInit, { tools }: Picked, approval?: Approval): AskRequest {
  if (approval && init.chatId) {
    return {
      mode: init.mode,
      q: init.question,
      chat: init.chatId,
      position: init.position,
      approval,
      tools,
    };
  }
  return {
    mode: init.mode,
    q: init.question,
    ...(init.history.length && { history: init.history }),
    ...(init.settings.model && { model: init.settings.model }),
    contextK: init.settings.contextK,
    think: init.settings.think,
    ...(init.about && { about: init.about }),
    ...(init.mode === 'research' && { web: init.settings.web }),
    ...(tools.length && init.chatId && { chat: init.chatId, position: init.position, tools }),
  };
}

export async function drive(
  key: string,
  init: RunInit,
  controller: AbortController,
  approval?: Approval,
  chosen?: Picked,
): Promise<void> {
  const epoch = aiLocalEpoch();
  let firstThink = 0;
  let lastThink = 0;
  let tokens = false;
  let events = 0;
  const ended: { end: Promise<void> | null } = { end: null };
  // a run thrown away or replaced at this key must not touch what replaced it
  const live = () => controllers.get(key) === controller;
  let carried = approval !== undefined;
  // a turn that ends without its call being answered must not stay "waiting" on the server
  const cleanup = async (): Promise<void> => {
    if (carried && init.chatId) {
      await dropPendingTurn(init.chatId, init.position).catch(() => false);
    }
  };
  const failed = async (code: AskErrorCode | 'network'): Promise<void> => {
    // the call was answered or dropped elsewhere: that turn, as saved there, wins
    if (code === 'not_found' && approval && init.chatId) return discardForReread(key, init.chatId);
    await cleanup();
    // a continuation has an answer on screen already: it is never kept for later
    if (code === 'ollama_unreachable' && !tokens && !approval && !init.local) {
      // the server's Ollama is away: the one on this computer answers when it is ready, but a
      // question kept earlier waits for the server
      if (!init.fromKept && (await localReady()))
        return drive(key, { ...init, local: true }, controller);
      return keepForLater(key, init);
    }
    return settle(key, init, 'failed', epoch);
  };
  const stopped = async (): Promise<void> => {
    await cleanup();
    return settle(key, init, 'stopped', epoch);
  };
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
        thinking: (getRun(key)?.thinking ?? '') + e.d,
        thinkSeconds: Math.max(1, Math.round((lastThink - firstThink) / 1000)),
      });
    } else if (e.t === 'token') {
      tokens = true;
      patch(key, { answer: (getRun(key)?.answer ?? '') + e.d });
    } else if (e.t === 'done') return settle(key, init, 'done', epoch);
    else if (e.t === 'error') return failed(e.code);
    else {
      const run = getRun(key);
      const change = run && (toolPatch(run, e) ?? researchPatch(run, e));
      if (change) patch(key, change);
      if (e.t === 'approve') return settle(key, init, 'waiting', epoch);
    }
    return null;
  };
  // the first terminal event wins; a research run reports through a callback, Ask through a stream
  const feed = (event: AskEvent) => {
    if (!ended.end && live()) ended.end = handle(event);
  };
  try {
    if (init.local) {
      await driveLocal(key, init, feed, controller.signal);
      if (!live()) return;
      if (ended.end) return await ended.end;
      return await (controller.signal.aborted ? stopped() : failed('server_error'));
    }
    const picked = chosen ?? (toolIds(init).length ? await pickTools(init) : NO_TOOLS);
    addSkipped(key, picked.skipped);
    carried ||= picked.tools.length > 0;
    const req = requestOf(init, picked, approval);
    if (init.mode === 'research') await researchStream(req, feed, controller.signal);
    else {
      for await (const event of askStream(req, controller.signal)) {
        feed(event);
        if (ended.end || !live()) break;
      }
    }
    if (!live()) return;
    if (ended.end) return await ended.end;
    await (controller.signal.aborted ? stopped() : failed('server_error'));
  } catch (e) {
    if (!live()) return;
    // a stream that throws after its terminal event was handled has already settled the run
    if (ended.end) return await ended.end;
    if (controller.signal.aborted) await stopped();
    else if (e instanceof ApiError && e.status === 0 && events > 0) await failed('network');
    else await failed(unreachable(e) ? 'ollama_unreachable' : 'network');
  } finally {
    if (controllers.get(key) === controller) controllers.delete(key);
  }
}
