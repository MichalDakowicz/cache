import { getClient } from '../auth';
import { ApiError, check } from '../request';
import { aiLocalEpoch } from './local';
import {
  forgetPending,
  markStuck,
  nextFree,
  pendingChat,
  readPending,
  updatePending,
  type PendingChat,
  type PendingTurn,
} from './offlineChats';

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';
const ATTEMPTS = 4;
const LOCK = 'cache-ai-offline-push';

/**
 * The server refused the data itself (a bad value, a denied write, an unknown column). Anything
 * else, a proxy's 4xx or 5xx or a lost connection included, may pass and is tried again.
 */
export function isDataError(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  if (e.code === FOREIGN_KEY_VIOLATION || e.code === UNIQUE_VIOLATION) return false;
  return /^(22|23)[0-9A-Z]{3}$/.test(e.code) || e.code === '42501' || e.code === 'PGRST204';
}

async function takenPositions(chatId: string): Promise<{ id: string; position: number }[]> {
  const rows = check(
    await getClient().from('ai_turns').select('id, position').eq('chat_id', chatId),
  );
  return rows as { id: string; position: number }[];
}

const columns = (t: PendingTurn) => ({
  question: t.turn.question,
  answer: t.turn.answer,
  sources: t.turn.sources,
  state: t.turn.state,
  from_notes: t.turn.fromNotes,
  model: t.turn.model,
  mode: t.turn.mode ?? 'ask',
  research: t.turn.research ?? null,
  tools: t.turn.tools ?? null,
  local: t.turn.local === true,
});

/**
 * Writes one turn at the first free position from `wanted`. A turn whose id the server has (an
 * earlier push, or a Try again on a turn it holds) updates that row instead, so nothing doubles.
 */
async function pushTurn(chatId: string, t: PendingTurn, wanted: number): Promise<number> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const taken = await takenPositions(chatId);
    const there = taken.find((r) => r.id === t.id);
    if (there) {
      check(
        await getClient().from('ai_turns').update(columns(t)).eq('id', t.id).eq('chat_id', chatId),
      );
      return there.position;
    }
    const position = nextFree(
      taken.map((r) => r.position),
      wanted,
    );
    const res = await getClient()
      .from('ai_turns')
      .insert({ id: t.id, chat_id: chatId, position, ...columns(t), created_at: t.createdAt });
    // another device took the position (or this very push landed): look again
    if (res.error?.code !== UNIQUE_VIOLATION) {
      check(res);
      return position;
    }
  }
  throw new Error('no free position');
}

const find = (id: string): PendingChat | undefined => readPending().find((c) => c.id === id);

/** A chat deleted in Recent is removed from the server too, if a push made it there. */
async function settleDeleted(id: string, alive: () => boolean): Promise<boolean> {
  if (!alive() || !find(id)?.deleted) return false;
  check(await getClient().from('ai_chats').delete().eq('id', id));
  if (alive()) forgetPending(id);
  return true;
}

/**
 * Sends one chat; stops quietly once this device was wiped, so none of its text goes out after.
 * What is still waiting is read again before each step: another tab may have sent or removed it.
 */
async function pushChat(id: string, epoch: number): Promise<void> {
  const alive = () => aiLocalEpoch() === epoch;
  const chat = find(id);
  if (!chat || !alive()) return;
  if (chat.deleted) {
    await settleDeleted(id, alive);
    return;
  }
  if (!chat.onServer) {
    check(
      await getClient().from('ai_chats').upsert(
        {
          id,
          title: chat.title,
          model: chat.model,
          context_k: chat.contextK,
          think: chat.think,
          web: chat.web,
          tools: chat.tools,
          created_at: chat.createdAt,
        },
        { onConflict: 'id', ignoreDuplicates: true },
      ),
    );
    if (!alive()) return;
    // deleted in Recent while this was on its way: it must not come back
    if (await settleDeleted(id, alive)) return;
    if (!find(id)) return;
    updatePending(id, (c) => (c.deleted ? c : { ...c, onServer: true }));
  }
  let floor = -1;
  for (const wanted of [...chat.turns].sort((a, b) => a.position - b.position)) {
    if (!alive()) return;
    const t = pendingChat(id)?.turns.find((x) => x.id === wanted.id);
    if (!t) continue;
    floor = await pushTurn(id, t, Math.max(t.position, floor + 1));
    // a newer save of this turn (Try again meanwhile) stays for the next push
    updatePending(id, (c) => {
      if (c.deleted) return c;
      const turns = c.turns.filter((x) => x.id !== t.id || x.version !== t.version);
      return turns.length ? { ...c, turns } : null;
    });
  }
  if (await settleDeleted(id, alive)) return;
  // a chat that never got a turn has nothing more to push
  if (pendingChat(id)?.turns.length === 0) forgetPending(id);
}

async function pushAll(only?: string): Promise<number> {
  const epoch = aiLocalEpoch();
  let done = 0;
  const ids = readPending()
    .filter((c) => only === undefined || c.id === only)
    .map((c) => c.id);
  for (const id of ids) {
    if (aiLocalEpoch() !== epoch) break;
    const now = find(id);
    if (!now || (now.stuck === true && now.deleted !== true)) continue;
    try {
      await pushChat(id, epoch);
      done += 1;
    } catch (e) {
      if ((e as { code?: unknown } | null)?.code === FOREIGN_KEY_VIOLATION) forgetPending(id);
      else if (isDataError(e)) markStuck(id);
    }
  }
  return done;
}

interface LockManagerLike {
  request<T>(name: string, run: () => Promise<T>): Promise<T>;
}

let queue: Promise<unknown> = Promise.resolve();

/** One push at a time in this browser (every tab), so two never work on the same chat. */
function exclusive<T>(run: () => Promise<T>): Promise<T> {
  const locks = (globalThis as { navigator?: { locks?: LockManagerLike } }).navigator?.locks;
  const next = queue.then(() => (locks ? locks.request(LOCK, run) : run()));
  queue = next.catch(() => undefined);
  return next;
}

let pushing: Promise<number> | null = null;

/**
 * Sends the chats and turns answered on this computer to the server, oldest chat first (only the
 * chat `only` names, when given). A turn that fails for a passing reason stays here for the next
 * try; a chat deleted on the server is dropped, and one whose data the server refuses stays here,
 * untouched, until the next app open or reconnect. Resolves with how many chats were sent
 * completely. Safe to call at any time and from anywhere.
 */
export function pushOfflineChats(only?: string): Promise<number> {
  if (only !== undefined) return exclusive(() => pushAll(only));
  pushing ??= exclusive(() => pushAll()).finally(() => {
    pushing = null;
  });
  return pushing;
}
