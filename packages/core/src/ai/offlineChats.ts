import { firstAnswerLine } from './format';
import { OFFLINE_CHATS_KEY } from './local';
import type { AskThink, Chat, ChatSummary, ContextK, NewChat, Turn, TurnInput } from './types';

/** A turn answered on this computer, waiting for the server; its id is the one the server will keep. */
export interface PendingTurn {
  id: string;
  position: number;
  createdAt: string;
  turn: TurnInput;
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
    const raw: unknown = JSON.parse(globalThis.localStorage.getItem(OFFLINE_CHATS_KEY) ?? 'null');
    return Array.isArray(raw) ? raw.filter(isChat) : [];
  } catch {
    return [];
  }
}

function writePending(all: PendingChat[]): void {
  try {
    globalThis.localStorage.setItem(OFFLINE_CHATS_KEY, JSON.stringify(all));
  } catch {
    throw new Error('offline chats could not be stored');
  }
}

export const pendingChat = (id: string): PendingChat | undefined =>
  readPending().find((c) => c.id === id);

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
    ...blank(input.id ?? crypto.randomUUID(), input.title, false),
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
  if (!pendingChat(id)) writePending([...readPending(), blank(id, '', true)]);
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

/** Saves a turn answered here; a second save at the same position (Try again) replaces it. */
export function savePendingTurn(chatId: string, position: number, turn: TurnInput): Turn {
  const now = new Date().toISOString();
  let saved: PendingTurn | null = null;
  updatePending(chatId, (c) => {
    const old = c.turns.find((t) => t.position === position);
    const mine: PendingTurn = {
      id: old?.id ?? crypto.randomUUID(),
      position,
      createdAt: old?.createdAt ?? now,
      turn,
    };
    saved = mine;
    const others = c.turns.filter((t) => t.position !== position);
    return {
      ...c,
      updatedAt: now,
      turns: [...others, mine].sort((a, b) => a.position - b.position),
    };
  });
  if (!saved) throw new Error('no offline chat');
  return asTurn(saved, position);
}

/**
 * The chat as the thread shows it: the server's turns, then the ones waiting here (moved to the
 * next free position when another device took theirs). A chat that only exists here has no server
 * part; null when the server's chat is gone.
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
  const taken = new Set(base.turns.map((t) => t.position));
  let floor = -1;
  const mine = [...pending.turns]
    .sort((a, b) => a.position - b.position)
    .filter((p) => !base.turns.some((t) => t.id === p.id))
    .map((p) => {
      const position = nextFree(taken, Math.max(p.position, floor + 1));
      taken.add(position);
      floor = position;
      return asTurn(p, position);
    });
  return { ...base, turns: [...base.turns, ...mine] };
}

/** Chats made here that the server does not have yet, among the server's list, newest first. */
export function withPendingChats(list: ChatSummary[], limit: number): ChatSummary[] {
  const known = new Set(list.map((c) => c.id));
  const mine = readPending()
    .filter((c) => !c.onServer && !known.has(c.id))
    .map((c) => ({
      id: c.id,
      title: c.title,
      updatedAt: c.updatedAt,
      firstAnswerLine: firstAnswerLine(c.turns[0]?.turn.answer ?? ''),
      waiting: false,
    }));
  return [...mine, ...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit);
}

export const dropPending = (id: string): void => updatePending(id, () => null);

/** A chat made here and not pushed yet takes its new title with it. */
export function renamePending(id: string, title: string): void {
  if (pendingChat(id)?.onServer === false) updatePending(id, (c) => ({ ...c, title }));
}
