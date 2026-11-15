import { getClient } from '../auth';
import { check } from '../request';
import {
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

/** Writes one turn at the first free position from `wanted`; its own id makes a second push a no-op. */
async function pushTurn(chatId: string, t: PendingTurn, wanted: number): Promise<number> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const taken = await takenPositions(chatId);
    const there = taken.find((r) => r.id === t.id);
    if (there) return there.position;
    const position = nextFree(
      taken.map((r) => r.position),
      wanted,
    );
    const res = await getClient()
      .from('ai_turns')
      .insert({
        id: t.id,
        chat_id: chatId,
        position,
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
        created_at: t.createdAt,
      });
    // another device took the position (or this very push landed): look again
    if (res.error?.code !== UNIQUE_VIOLATION) {
      check(res);
      return position;
    }
  }
  throw new Error('no free position');
}

async function pushChat(chat: PendingChat): Promise<void> {
  if (!chat.onServer) {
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
    updatePending(chat.id, (c) => ({ ...c, onServer: true }));
  }
  let floor = -1;
  for (const t of [...chat.turns].sort((a, b) => a.position - b.position)) {
    floor = await pushTurn(chat.id, t, Math.max(t.position, floor + 1));
    updatePending(chat.id, (c) => {
      const turns = c.turns.filter((x) => x.id !== t.id);
      return turns.length ? { ...c, turns } : null;
    });
  }
  // a chat that never got a turn has nothing more to push
  if (pendingChat(chat.id)?.turns.length === 0) updatePending(chat.id, () => null);
}

let pushing: Promise<number> | null = null;

/**
 * Sends the chats and turns answered on this computer to the server, oldest chat first. A turn that
 * fails stays here for the next try; one whose chat was deleted on the server is dropped. Resolves
 * with how many chats were sent completely. Safe to call at any time and from anywhere.
 */
export function pushOfflineChats(): Promise<number> {
  pushing ??= (async () => {
    let done = 0;
    for (const chat of readPending()) {
      try {
        await pushChat(chat);
        done += 1;
      } catch (e) {
        if ((e as { code?: unknown } | null)?.code === FOREIGN_KEY_VIOLATION) {
          updatePending(chat.id, () => null);
        }
      }
    }
    return done;
  })().finally(() => {
    pushing = null;
  });
  return pushing;
}
