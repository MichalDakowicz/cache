import { getClient } from '../auth';
import { randomToken } from '../randomToken';

export interface TagChange {
  /** `notes` and `docs`: a tag was added to or removed from that note or doc; `tags`: a tag itself changed. */
  table: 'notes' | 'docs' | 'tags';
  type: 'insert' | 'update' | 'delete';
  id: string;
  /** A `tags` update that changed the name; absent when the event does not say. */
  renamed?: boolean;
}

type Row = { id?: string; note_id?: string; doc_id?: string; name?: string };

/** Only a name that is known to differ counts; the old row usually carries just its id. */
const renamed = (p: { old: unknown; new: unknown }): boolean => {
  const [before, after] = [(p.old as Row).name, (p.new as Row).name];
  return before !== undefined && after !== undefined && before !== after;
};

/**
 * Calls onChange for tag links (note_tags, doc_tags) and tags. A link carries the id of the note
 * or doc it belongs to, so that one row can be read again. Own topic per subscription.
 */
export function subscribeTags(onChange: (change: TagChange) => void): () => void {
  const client = getClient();
  const channel = client.channel(`cache-tags:${randomToken()}`);
  const watch = (table: string, as: TagChange['table'], key: keyof Row) =>
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, (p) => {
      const type = p.eventType.toLowerCase() as TagChange['type'];
      const row = (type === 'delete' ? p.old : p.new) as Row;
      const id = row[key];
      if (!id) return;
      onChange({
        table: as,
        type,
        id,
        ...(as === 'tags' && type === 'update' && { renamed: renamed(p) }),
      });
    });
  watch('note_tags', 'notes', 'note_id');
  watch('doc_tags', 'docs', 'doc_id');
  watch('tags', 'tags', 'id');
  channel.subscribe();
  return () => void client.removeChannel(channel);
}
