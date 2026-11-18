import type { UnsyncedEdits } from '@cache/core';

export interface DisconnectRequest {
  read: () => Promise<UnsyncedEdits | 'none' | 'unknown'>;
  disconnect: () => void;
  confirm: (edits: UnsyncedEdits) => void;
  /** The copy exists but cannot be read: nothing is disconnected, and the next tap reads again. */
  unreadable: () => void;
}

/** One tap on Disconnect: straight through, behind the confirm sheet, or refused with a toast. */
export async function requestDisconnect(r: DisconnectRequest): Promise<void> {
  const found = await r.read();
  if (found === 'unknown') r.unreadable();
  else if (found === 'none') r.disconnect();
  else r.confirm(found);
}

/**
 * What Disconnect finds waiting. A copy that could not be opened in this run reads as nothing in
 * memory but may hold unsent edits on disk, so it is never "nothing waiting".
 */
export async function readForDisconnect(
  read: DisconnectRequest['read'],
  copyUnreadable: () => boolean,
): ReturnType<DisconnectRequest['read']> {
  const found = await read();
  return copyUnreadable() ? 'unknown' : found;
}
