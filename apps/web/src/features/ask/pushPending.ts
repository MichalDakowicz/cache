import { pendingChat, pushOfflineChats, retryStuck } from '@cache/core';
import { emit, markSettled } from './askRunStore';

/** Sends the chats answered on this computer to the server; lists then read again. */
export async function pushAndRefresh(retry = false): Promise<void> {
  // a chat the server refused earlier is tried again when the app opens or the connection returns
  if (retry) retryStuck();
  const sent = await pushOfflineChats();
  if (sent === 0) return;
  markSettled();
  emit();
}

/** Right after a local answer was saved: if the server may be back, its chat goes there now. */
export function pushPendingNow(): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  void pushAndRefresh();
}

/** After any save: an answer held here (made here, or behind waiting turns) is sent as soon as it can be. */
export function pushIfWaiting(chatId: string, local: boolean): void {
  if (local || pendingChat(chatId)) pushPendingNow();
}
