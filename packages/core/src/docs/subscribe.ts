import { getClient } from '../auth';
import { randomToken } from '../randomToken';
import type { DocChange } from './types';

/**
 * Calls onChange for every insert/update/delete on docs; returns the unsubscribe function.
 * Every subscription gets its own topic: the client returns a still-leaving channel for a reused
 * one, and a rebuilt subscription would then never get its callback.
 */
export function subscribeDocs(onChange: (change: DocChange) => void): () => void {
  const client = getClient();
  const channel = client
    .channel(`cache-docs:${randomToken()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, (p) => {
      const type = p.eventType.toLowerCase() as DocChange['type'];
      const row = (type === 'delete' ? p.old : p.new) as { id?: string };
      if (row.id) onChange({ type, id: row.id });
    })
    .subscribe();
  return () => void client.removeChannel(channel);
}
