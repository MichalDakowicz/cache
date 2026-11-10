import { getClient } from '../auth';
import { randomToken } from '../randomToken';
import type { NoteChange } from './types';

/**
 * Calls onChange for every insert/update/delete on notes; returns the unsubscribe function.
 * Every subscription gets its own topic: the client returns a still-leaving channel for a reused
 * one, and a rebuilt subscription would then never get its callback.
 */
export function subscribeNotes(onChange: (change: NoteChange) => void): () => void {
  const client = getClient();
  const channel = client
    .channel(`cache-notes:${randomToken()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, (p) => {
      const type = p.eventType.toLowerCase() as NoteChange['type'];
      const row = (type === 'delete' ? p.old : p.new) as { id?: string };
      if (row.id) onChange({ type, id: row.id });
    })
    .subscribe();
  return () => void client.removeChannel(channel);
}
