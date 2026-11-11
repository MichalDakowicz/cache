import { getClient } from '../auth';
import { randomToken } from '../randomToken';
import type { DeviceChange } from './revoked';

/**
 * Calls onChange for every insert/update/delete on devices (RLS decides which rows are seen);
 * returns the unsubscribe function. Own topic per subscription, like subscribeNotes.
 */
export function subscribeDevices(onChange: (change: DeviceChange) => void): () => void {
  const client = getClient();
  const channel = client
    .channel(`cache-devices:${randomToken()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'devices' }, (p) => {
      const type = p.eventType.toLowerCase() as DeviceChange['type'];
      const row = (type === 'delete' ? p.old : p.new) as { id?: string; revoked_at?: unknown };
      if (row.id) onChange({ type, id: row.id, revoked: !!row.revoked_at });
    })
    .subscribe();
  return () => void client.removeChannel(channel);
}
