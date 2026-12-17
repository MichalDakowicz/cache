import { getClient } from '../auth';
import { randomToken } from '../randomToken';
import type { RemoteChange } from '../sync/applyChange';

/** Calls onChange for every insert/update/delete on images, as subscribeWorkspaces does. */
export function subscribeImages(onChange: (change: RemoteChange) => void): () => void {
  const client = getClient();
  const channel = client
    .channel(`cache-images:${randomToken()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'images' }, (p) => {
      const type = p.eventType.toLowerCase() as RemoteChange['type'];
      const row = (type === 'delete' ? p.old : p.new) as { id?: string };
      if (row.id) onChange({ type, id: row.id });
    })
    .subscribe();
  return () => void client.removeChannel(channel);
}
