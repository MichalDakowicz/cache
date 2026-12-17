import { getClient } from '../auth';
import { randomToken } from '../randomToken';
import type { FolderChange } from './model';

/**
 * Calls onChange for every insert/update/delete on folders; returns the unsubscribe function.
 * Every subscription gets its own topic, as subscribeWorkspaces does.
 */
export function subscribeFolders(onChange: (change: FolderChange) => void): () => void {
  const client = getClient();
  const channel = client
    .channel(`cache-folders:${randomToken()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'folders' }, (p) => {
      const type = p.eventType.toLowerCase() as FolderChange['type'];
      const row = (type === 'delete' ? p.old : p.new) as { id?: string };
      if (row.id) onChange({ type, id: row.id });
    })
    .subscribe();
  return () => void client.removeChannel(channel);
}
