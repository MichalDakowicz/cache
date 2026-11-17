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
