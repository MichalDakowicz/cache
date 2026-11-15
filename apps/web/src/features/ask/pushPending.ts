import { pushOfflineChats } from '@cache/core';
import { emit, markSettled } from './askRunStore';

/** Sends the chats answered on this computer to the server; lists then read again. */
export async function pushAndRefresh(): Promise<void> {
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
