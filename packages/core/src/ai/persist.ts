import { getChat, saveTurn } from './chats';
import { aiLocalEpoch } from './local';
import { mergePending, pendingChat, savePendingTurn, trackServerChat } from './offlineChats';
import { isDataError, pushOfflineChats } from './offlinePush';
import type { Chat, Turn, TurnInput } from './types';

export interface PersistOptions {
  /** The id of the turn this one replaces (Try again). */
  retryOf?: string | undefined;
  /** The wipe epoch the run started in; nothing is written to this device after a wipe. */
  epoch?: number | undefined;
}

/**
 * Saves a finished turn. A turn the server answered goes to the server after the chat's waiting
 * turns have been sent (so the order holds); it is held here only when the chat itself is not on
 * the server and cannot be sent. A turn answered on this computer waits here behind the chat's
 * waiting turns, or when the server cannot take it right now, to be pushed later.
 */
export async function persistTurn(
  chatId: string,
  position: number,
  turn: TurnInput,
  save: typeof saveTurn = saveTurn,
  opts: PersistOptions = {},
): Promise<Turn> {
  const epoch = opts.epoch ?? aiLocalEpoch();
  const hold = (): Turn => {
    // a sign-out or wipe came while this was saving: none of its text goes back to the device
    if (aiLocalEpoch() !== epoch) throw new Error('local data was wiped');
    return savePendingTurn(chatId, position, turn, opts.retryOf);
  };
  if (turn.local !== true) {
    if (pendingChat(chatId)) {
      await pushOfflineChats(chatId);
      if (pendingChat(chatId)?.onServer === false) return hold();
    }
    return save(chatId, position, turn);
  }
  if (pendingChat(chatId)) return hold();
  try {
    return await save(chatId, position, turn);
  } catch (e) {
    if (isDataError(e)) throw e;
    if (aiLocalEpoch() !== epoch) throw new Error('local data was wiped');
    trackServerChat(chatId);
    return hold();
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
