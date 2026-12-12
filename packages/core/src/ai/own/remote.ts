import { getClient } from '../../auth';
import { check } from '../../request';
import type { ContentTable } from '../../sync/types';
import type { RemoteFull, RemoteLight, VectorRemote } from './sync';

const PAGE = 1000;

interface Row {
  id: string;
  note_id: string | null;
  doc_id: string | null;
  chunk: number;
  content_hash: string;
  heading?: string;
  content?: string;
  embedding?: unknown;
}

const place = (r: Row): { table: ContentTable; id: string } | null =>
  r.note_id ? { table: 'notes', id: r.note_id } : r.doc_id ? { table: 'docs', id: r.doc_id } : null;

/** The owner's `embeddings` rows, read through the same session as every other table. */
export function createSupabaseVectorRemote(): VectorRemote {
  return {
    async list(model, signal) {
      const client = getClient();
      const out: RemoteLight[] = [];
      // the API may cap one response below 1000 rows, so only an empty page ends it; paging by id never skips a row written meanwhile
      for (let last: string | null = null; ;) {
        const base = client
          .from('embeddings')
          .select('id,note_id,doc_id,chunk,content_hash')
          .eq('model', model);
        const paged = (last === null ? base : base.gt('id', last)).order('id').limit(PAGE);
        const page = check(await (signal ? paged.abortSignal(signal) : paged)) as unknown as Row[];
        for (const r of page) {
          const at = place(r);
          if (at) out.push({ ...at, chunk: r.chunk, hash: r.content_hash });
        }
        const tail = page[page.length - 1];
        if (!tail) return out;
        last = tail.id;
      }
    },
    async fetch(table, ids, model, signal) {
      const column = table === 'notes' ? 'note_id' : 'doc_id';
      const query = getClient()
        .from('embeddings')
        .select('note_id,doc_id,chunk,content_hash,heading,content,embedding')
        .eq('model', model)
        .in(column, ids);
      const rows = check(await (signal ? query.abortSignal(signal) : query)) as unknown as Row[];
      return rows.flatMap((r): RemoteFull[] => {
        const at = place(r);
        return at
          ? [
              {
                ...at,
                chunk: r.chunk,
                hash: r.content_hash,
                heading: r.heading ?? '',
                content: r.content ?? '',
                vector: r.embedding,
              },
            ]
          : [];
      });
    },
  };
}
