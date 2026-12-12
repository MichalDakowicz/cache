import { getClient } from '../auth';
import { randomToken } from '../randomToken';
import type { WorkspaceChange } from './model';

/**
 * Calls onChange for every insert/update/delete on workspaces; returns the unsubscribe function.
 * Every subscription gets its own topic, as subscribeNotes does.
 */
export function subscribeWorkspaces(onChange: (change: WorkspaceChange) => void): () => void {
  const client = getClient();
  const channel = client
    .channel(`cache-workspaces:${randomToken()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'workspaces' }, (p) => {
      const type = p.eventType.toLowerCase() as WorkspaceChange['type'];
      const row = (type === 'delete' ? p.old : p.new) as { id?: string };
      if (row.id) onChange({ type, id: row.id });
    })
    .subscribe();
  return () => void client.removeChannel(channel);
}
