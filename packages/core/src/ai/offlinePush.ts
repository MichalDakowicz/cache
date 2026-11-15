import { getClient } from '../auth';
import { check, isPermanentError } from '../request';
import { aiLocalEpoch } from './local';
import {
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

/** Sends one chat; stops quietly once this device was wiped, so none of its text goes out after. */
async function pushChat(chat: PendingChat, epoch: number): Promise<void> {
  const alive = () => aiLocalEpoch() === epoch;
  if (!chat.onServer) {
    if (!alive()) return;
    check(
      await getClient().from('ai_chats').upsert(
        {
          id: chat.id,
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
    if (!pendingChat(chat.id)) {
      check(await getClient().from('ai_chats').delete().eq('id', chat.id));
      return;
    }
    updatePending(chat.id, (c) => ({ ...c, onServer: true }));
  }
  let floor = -1;
  for (const t of [...chat.turns].sort((a, b) => a.position - b.position)) {
    if (!alive()) return;
    floor = await pushTurn(chat.id, t, Math.max(t.position, floor + 1));
    // a newer save of this turn (Try again meanwhile) stays for the next push
    updatePending(chat.id, (c) => {
      const turns = c.turns.filter((x) => x.id !== t.id || (x.version ?? 0) !== (t.version ?? 0));
      return turns.length ? { ...c, turns } : null;
    });
  }
  // a chat that never got a turn has nothing more to push
  if (pendingChat(chat.id)?.turns.length === 0) updatePending(chat.id, () => null);
}

let pushing: Promise<number> | null = null;

/**
 * Sends the chats and turns answered on this computer to the server, oldest chat first. A turn that
 * fails for a passing reason stays here for the next try; a chat deleted on the server is dropped,
 * and one the server refuses for good stays here, untouched, and is not tried again. Resolves with
 * how many chats were sent completely. Safe to call at any time and from anywhere.
 */
export function pushOfflineChats(): Promise<number> {
  pushing ??= (async () => {
    const epoch = aiLocalEpoch();
    let done = 0;
    for (const chat of readPending().filter((c) => c.stuck !== true)) {
      if (aiLocalEpoch() !== epoch) break;
      try {
        await pushChat(chat, epoch);
        done += 1;
      } catch (e) {
        if ((e as { code?: unknown } | null)?.code === FOREIGN_KEY_VIOLATION) {
          updatePending(chat.id, () => null);
        } else if (isPermanentError(e)) {
          markStuck(chat.id);
        }
      }
    }
    return done;
  })().finally(() => {
    pushing = null;
  });
  return pushing;
}
