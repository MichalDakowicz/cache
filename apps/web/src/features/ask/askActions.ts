import {
  dropKept,
  getChatWithPending,
  keepQuestion,
  pushOfflineChats,
  trackServerChat,
  type AskAbout,
  type AskMode,
  type KeptQuestion,
} from '@cache/core';
import { readableAbout } from './aboutReadable';
import { navigate } from '../../lib/nav';
import { askHash } from './askRoute';
import { makeChat } from './askChat';
import {
  forgetKeptScope,
  rememberKeptScope,
  rememberRunScope,
  runScope,
  scopeFor,
} from './askScope';
import { resolveAskScope } from '../workspaces/searchScope';
import {
  abandonWaiting,
  FIND_KEY,
  freePosition,
  resumeRun,
  runKey,
  runsOf,
  startRun,
} from './askRuns';
import type { ChatSettings } from './chatSettings';
import { localReady } from './localAi';
import { historyBefore, mergeTurns, nextPosition, type TurnView } from './turnViews';

export interface SendInput {
  q: string;
  mode: AskMode;
  settings: ChatSettings;
  /** Only the first question of a chat carries its context. */
  about?: AskAbout | undefined;
  /** The chat to continue; null starts a new one. */
  chatId: string | null;
  /** The chat's turns so far, for the history and the next position. */
  turns: TurnView[];
  offline: boolean;
  /** A kept question being sent now: it leaves the device once the answer is under way. */
  keptId?: string | undefined;
  /** Where it was asked; left out, the scope in force now (a kept question brings its own). */
  workspace?: string | null | undefined;
}

/**
 * What each chat is about (a doc or a selection), for this tab only: every follow-up in the
 * thread carries it, so the doc keeps ranking first. Never stored.
 */
const aboutByChat = new Map<string, AskAbout>();

export const forgetAbouts = (): void => aboutByChat.clear();

/** A deleted chat leaves nothing behind. */
export const forgetAbout = (chatId: string): void => {
  aboutByChat.delete(chatId);
};

/** A kept question leaves the device with the scope it was asked in. */
function dropKeptQuestion(id: string): void {
  dropKept(id);
  forgetKeptScope(id);
}

/** The server cannot be asked right now: the question waits on this device. */
function keep(input: SendInput, workspace: string | null): void {
  const kept: KeptQuestion = {
    id: crypto.randomUUID(),
    chatId: input.chatId,
    q: input.q,
    mode: input.mode,
    ...(input.about && { about: input.about }),
    ...(input.mode === 'research' && { web: input.settings.web }),
    createdAt: new Date().toISOString(),
  };
  keepQuestion(kept);
  rememberKeptScope(kept.id, workspace);
  if (input.keptId) dropKeptQuestion(input.keptId);
  navigate(askHash.kept(kept.id));
}

/**
 * Sends one question and moves to the page that shows it. Find is not saved; an Ask makes its
 * chat first (the title is the question), then streams into it.
 */
export async function sendQuestion(input: SendInput): Promise<void> {
  const q = input.q.trim();
  if (!q) return;
  // fixed now, before anything waits: a retry, a kept question or the local search keep it
  const asking = scopeFor(input.workspace, input.keptId);
  // the server is away: the Ollama on this computer answers when it is ready, else the question waits
  const away = input.offline && (await localReady());
  const workspace = await asking;
  if (input.offline && !away) return keep({ ...input, q }, workspace);
  const { settings, about } = input;
  const fromKept = input.keptId !== undefined;
  if (input.mode === 'find') {
    startRun({
      key: FIND_KEY,
      chatId: null,
      position: 0,
      mode: 'find',
      question: q,
      settings,
      history: [],
      about: await readableAbout(about),
      fresh: false,
      local: away,
      fromKept,
      workspace,
    });
    rememberRunScope(FIND_KEY, workspace);
    if (input.keptId) dropKeptQuestion(input.keptId);
    return navigate(askHash.find());
  }
  // a follow-up counts as Deny for a call the chat still waits on
  if (input.chatId) await abandonWaiting(input.chatId, input.turns);
  let chatId = input.chatId;
  let local = away;
  const fresh = chatId === null;
  if (!chatId) {
    const made = await makeChat(q, settings, away);
    if (!made) return keep({ ...input, q }, workspace);
    chatId = made.id;
    local = made.local;
  } else if (local) {
    try {
      trackServerChat(chatId);
    } catch {
      return keep({ ...input, q }, workspace);
    }
  }
  if (about && !aboutByChat.has(chatId)) aboutByChat.set(chatId, about);
  const chatAbout = await readableAbout(about ?? aboutByChat.get(chatId));
  const position = freePosition(chatId, nextPosition(input.turns), q);
  startRun({
    key: runKey(chatId, position),
    chatId,
    position,
    mode: input.mode,
    question: q,
    settings,
    history: historyBefore(input.turns, position),
    about: chatAbout,
    fresh,
    local,
    fromKept,
    workspace,
  });
  rememberRunScope(runKey(chatId, position), workspace);
  if (input.keptId) dropKeptQuestion(input.keptId);
  navigate(askHash.chat(chatId));
}

/** Try again: the same question at the same place, with only the turns before it as history. */
export function retryTurn(
  turn: TurnView,
  chatId: string,
  turns: TurnView[],
  settings: ChatSettings,
): void {
  const waiting = turns.some((t) => t.state === 'waiting');
  void (waiting ? abandonWaiting(chatId, turns) : Promise.resolve())
    .then(() => readableAbout(aboutByChat.get(chatId)))
    .then(async (about) => {
      const workspace = runScope(runKey(chatId, turn.position)) ?? (await resolveAskScope());
      rememberRunScope(runKey(chatId, turn.position), workspace);
      startRun({
        key: runKey(chatId, turn.position),
        chatId,
        position: turn.position,
        mode: turn.mode,
        question: turn.question,
        settings,
        history: historyBefore(turns, turn.position),
        about,
        fresh: false,
        retryOf: turn.savedId ?? undefined,
        workspace,
      });
    });
}

/** Allow once or Deny on the call a turn waits on: the run goes on in the same turn. */
export function decideTurn(
  view: TurnView,
  chatId: string,
  settings: ChatSettings,
  allow: boolean,
): void {
  if (!view.pending) return;
  void resumeRun(
    {
      key: runKey(chatId, view.position),
      chatId,
      position: view.position,
      mode: view.mode,
      question: view.question,
      settings,
      history: [],
      about: undefined,
      fresh: false,
    },
    { id: view.pending.id, allow },
    view,
  );
}

/**
 * The web switch a kept question goes out with: the choice it was asked with, else the chat's own
 * when it is sent from its page, else the device default.
 */
function keptWeb(
  kept: KeptQuestion,
  chat: { web: boolean } | null,
  useChatWeb: boolean,
  settings: ChatSettings,
): boolean {
  if (kept.web !== undefined) return kept.web;
  if (chat && useChatWeb) return chat.web;
  return settings.web;
}

/** "Ask now": a kept question goes out, into its chat when it had one. */
export async function askKept(
  kept: KeptQuestion,
  settings: ChatSettings,
  /** A question kept in a chat is sent with that chat's web flag, not the device's default. */
  useChatWeb = false,
): Promise<void> {
  // a chat made on this computer may not be on the server yet: it is sent first, and one that
  // cannot be sent still opens from here
  if (kept.chatId) await pushOfflineChats();
  const chat = kept.chatId ? await getChatWithPending(kept.chatId).catch(() => null) : null;
  await sendQuestion({
    q: kept.q,
    mode: kept.mode,
    settings: { ...settings, web: keptWeb(kept, chat, useChatWeb, settings) },
    about: kept.about,
    chatId: chat ? chat.id : null,
    turns: mergeTurns(chat, chat ? runsOf(chat.id) : []),
    offline: false,
    keptId: kept.id,
  });
}
