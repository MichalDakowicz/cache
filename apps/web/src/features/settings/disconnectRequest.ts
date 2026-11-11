import type { UnsyncedEdits } from '../sync/unsynced';

export interface DisconnectRequest {
  read: () => Promise<UnsyncedEdits | 'none' | 'unknown'>;
  disconnect: () => void;
  confirm: (edits: UnsyncedEdits) => void;
  /** The copy exists but cannot be read: nothing is disconnected, and the next click reads again. */
  unreadable: () => void;
}

/** One click on Disconnect: straight through, behind the confirm sheet, or refused with a toast. */
export async function requestDisconnect(r: DisconnectRequest): Promise<void> {
  const found = await r.read();
  if (found === 'unknown') r.unreadable();
  else if (found === 'none') r.disconnect();
  else r.confirm(found);
}
