import { isPermanentError } from '../request';
import { getChat, saveTurn } from './chats';
import { mergePending, pendingChat, savePendingTurn, trackServerChat } from './offlineChats';
import type { Chat, Turn, TurnInput } from './types';

/**
 * Saves a finished turn. A chat that has turns waiting on this device keeps them there with the
 * rest; otherwise the server gets it, and a turn answered on this computer that the server cannot
 * take right now waits here instead, to be pushed later.
 */
export async function persistTurn(
  chatId: string,
  position: number,
  turn: TurnInput,
  save: typeof saveTurn = saveTurn,
): Promise<Turn> {
  if (pendingChat(chatId)) return savePendingTurn(chatId, position, turn);
  try {
    return await save(chatId, position, turn);
  } catch (e) {
    if (turn.local !== true || isPermanentError(e)) throw e;
    trackServerChat(chatId);
    return savePendingTurn(chatId, position, turn);
  }
}

/** The chat with the turns waiting on this device; one made here opens without the server. */
export async function getChatWithPending(id: string): Promise<Chat | null> {
  const pending = pendingChat(id);
  if (!pending) return getChat(id);
  let chat: Chat | null = null;
  try {
    chat = await getChat(id);
  } catch (e) {
    // a chat the server has cannot be shown without it
    if (pending.onServer) throw e;
  }
  return mergePending(chat, pending);
}
