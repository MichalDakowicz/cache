import { keyValueStore } from '../platform/keyValue';
import { randomUuid } from '../randomToken';
import { firstAnswerLine } from './format';
import { OFFLINE_CHATS_KEY } from './local';
import type { AskThink, Chat, ChatSummary, ContextK, NewChat, Turn, TurnInput } from './types';

/**
 * A turn answered on this computer, waiting for the server; its id is the one the server will
 * keep. A Try again on a turn the server has keeps that turn's id, so the push updates its row.
 */
export interface PendingTurn {
  id: string;
  position: number;
  createdAt: string;
  turn: TurnInput;
  /** Unique per save of this turn, so a push in flight never removes a newer version. */
  version?: number | string;
}

/**
 * A chat with turns the server has not seen yet. `onServer` false: the chat itself was made here
 * and is created on the server first. Kept in this device's storage and wiped with the local copy.
 */
export interface PendingChat {
  id: string;
  title: string;
  model: string | null;
  contextK: ContextK | null;
  think: AskThink | null;
  web: boolean;
  tools: string[];
  createdAt: string;
  updatedAt: string;
  onServer: boolean;
  turns: PendingTurn[];
  /** The server refused this chat for good: it stays here as it is and is not pushed again. */
  stuck?: boolean;
  /** Deleted in Recent: only the server's copy (if the push made one) is left to remove. */
  deleted?: boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isTurn = (t: unknown): t is PendingTurn =>
  isRecord(t) &&
  typeof t.id === 'string' &&
  typeof t.position === 'number' &&
  typeof t.createdAt === 'string' &&
  isRecord(t.turn);

const isChat = (c: unknown): c is PendingChat =>
  isRecord(c) &&
  typeof c.id === 'string' &&
  typeof c.title === 'string' &&
  typeof c.onServer === 'boolean' &&
  Array.isArray(c.turns) &&
  c.turns.every(isTurn);

export function readPending(): PendingChat[] {
  try {
    const raw: unknown = JSON.parse(keyValueStore().getItem(OFFLINE_CHATS_KEY) ?? 'null');
    return Array.isArray(raw) ? raw.filter(isChat) : [];
  } catch {
    return [];
  }
}

function writePending(all: PendingChat[]): void {
  try {
    keyValueStore().setItem(OFFLINE_CHATS_KEY, JSON.stringify(all));
  } catch {
    throw new Error('offline chats could not be stored');
  }
}

export const pendingChat = (id: string): PendingChat | undefined =>
  readPending().find((c) => c.id === id && c.deleted !== true);

/** Changes one chat in storage; `change` returning null removes it. */
export function updatePending(id: string, change: (c: PendingChat) => PendingChat | null): void {
  writePending(readPending().flatMap((c) => (c.id === id ? (change(c) ?? []) : [c])));
}

const blank = (id: string, title: string, onServer: boolean): PendingChat => {
  const now = new Date().toISOString();
  return {
    id,
    title,
    model: null,
    contextK: null,
    think: null,
    web: false,
    tools: [],
    createdAt: now,
    updatedAt: now,
    onServer,
    turns: [],
  };
};

/** A chat made on this device while the server is away; the id is the one the server will keep. */
export function startOfflineChat(input: NewChat): PendingChat {
  const chat: PendingChat = {
    ...blank(input.id ?? randomUuid(), input.title, false),
    model: input.model ?? null,
    contextK: input.contextK ?? null,
    think: input.think ?? null,
    web: input.web ?? false,
    tools: input.tools ?? [],
  };
  writePending([...readPending(), chat]);
  return chat;
}

/** A chat that is on the server gets a turn written here: it is noted so the turn is pushed later. */
export function trackServerChat(id: string): void {
  if (!readPending().some((c) => c.id === id))
    writePending([...readPending(), blank(id, '', true)]);
}

const asTurn = (p: PendingTurn, position: number): Turn => ({
  id: p.id,
  position,
  question: p.turn.question,
  answer: p.turn.answer,
  sources: p.turn.sources,
  state: p.turn.state,
  fromNotes: p.turn.fromNotes,
  model: p.turn.model,
  mode: p.turn.mode ?? 'ask',
  research: p.turn.research ?? null,
  tools: p.turn.tools ?? null,
  local: p.turn.local === true,
  createdAt: p.createdAt,
});

/** The first position from `wanted` on that is not taken. */
export function nextFree(taken: Iterable<number>, wanted: number): number {
  const used = new Set(taken);
  let position = wanted;
  while (used.has(position)) position += 1;
  return position;
}

/**
 * Saves a turn answered here. `retryOf` is the id of the turn this one replaces (Try again): a
 * pending turn with that id is replaced in place, and one the server has is updated when pushed.
 */
export function savePendingTurn(
  chatId: string,
  position: number,
  turn: TurnInput,
  retryOf?: string,
): Turn {
  const now = new Date().toISOString();
  let saved: PendingTurn | null = null;
  updatePending(chatId, (c) => {
    if (c.deleted) return c;
    const old = retryOf ? c.turns.find((t) => t.id === retryOf) : undefined;
    const mine: PendingTurn = {
      id: old?.id ?? retryOf ?? randomUuid(),
      position: old?.position ?? position,
      createdAt: old?.createdAt ?? now,
      version: randomUuid(),
      turn,
    };
    saved = mine;
    const others = c.turns.filter((t) => t.id !== mine.id);
    return {
      ...c,
      updatedAt: now,
      turns: [...others, mine].sort((a, b) => a.position - b.position),
    };
  });
  if (!saved) throw new Error('no offline chat');
  return asTurn(saved, position);
}

/** The chat has turns the server refused for good: it is not pushed again. */
export const markStuck = (id: string): void => updatePending(id, (c) => ({ ...c, stuck: true }));

/** Every stuck chat is tried again (app open, connection back): a fixed server unblocks it. */
export function retryStuck(): void {
  if (!readPending().some((c) => c.stuck)) return;
  writePending(readPending().map((c) => ({ ...c, stuck: false })));
}

/**
 * The chat as the thread shows it: the server's turns, then the ones waiting here (moved to the
 * next free position when another device took theirs). A pending turn that has the id of a
 * server turn is that turn's newer version and takes its place. A chat that only exists here has
 * no server part; null when the server's chat is gone.
 */
export function mergePending(chat: Chat | null, pending: PendingChat): Chat | null {
  const base: Chat | null =
    chat ??
    (pending.onServer
      ? null
      : {
          id: pending.id,
          title: pending.title,
          model: pending.model,
          contextK: pending.contextK,
          think: pending.think,
          web: pending.web,
          tools: pending.tools,
          createdAt: pending.createdAt,
          updatedAt: pending.updatedAt,
          turns: [],
        });
  if (!base) return null;
  const mine = new Set(pending.turns.map((p) => p.id));
  const replaced = new Map(base.turns.filter((t) => mine.has(t.id)).map((t) => [t.id, t.position]));
  const kept = base.turns.filter((t) => !mine.has(t.id));
  const taken = new Set([...kept.map((t) => t.position), ...replaced.values()]);
  let floor = -1;
  const turns = [...pending.turns]
    .sort((a, b) => a.position - b.position)
    .map((p) => {
      const at = replaced.get(p.id);
      const position = at ?? nextFree(taken, Math.max(p.position, floor + 1));
      taken.add(position);
      floor = Math.max(floor, position);
      return asTurn(p, position);
    });
  return { ...base, turns: [...kept, ...turns].sort((a, b) => a.position - b.position) };
}

/** Chats made here that the server does not have yet, among the server's list, newest first. */
export function withPendingChats(list: ChatSummary[], limit: number): ChatSummary[] {
  const known = new Set(list.map((c) => c.id));
  const mine = readPending()
    .filter((c) => !c.onServer && !c.deleted && !known.has(c.id))
    .map((c) => ({
      id: c.id,
      title: c.title,
      updatedAt: c.updatedAt,
      firstAnswerLine: firstAnswerLine(c.turns[0]?.turn.answer ?? ''),
      waiting: false,
    }));
  return [...mine, ...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit);
}

/**
 * A chat deleted in Recent. One made here is kept as a bare mark (no text) until the push has
 * removed whatever of it reached the server; one the server already has needs no mark.
 */
export function dropPending(id: string): void {
  updatePending(id, (c) => (c.onServer ? null : { ...c, turns: [], deleted: true }));
}

/** A chat that is gone from here for good (its mark was acted on, or the server lost it). */
export const forgetPending = (id: string): void => updatePending(id, () => null);

/** A chat made here and not pushed yet takes its new title with it. */
export function renamePending(id: string, title: string): void {
  if (pendingChat(id)?.onServer === false) updatePending(id, (c) => ({ ...c, title }));
}
