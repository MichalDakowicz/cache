import { searchRows } from '../../search/local';
import { toResult, type SearchRow } from '../../search/rank';
import type { SearchResult } from '../../search/types';
import type { ContentTable, ViewRow } from '../../sync/types';
import type { WorkspaceScope } from '../../workspaces/model';
import { ownCopy } from './copy';
import { QUERY_EMBED_MS } from './embedQuery';
import { SIDE_LIMIT, closest, fuse } from './fuse';
import { gather, keyOf, withDistance } from './gather';

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const FIRST_WORDS = 18;
const firstWords = (s: string): string =>
  s.replace(/\s+/g, ' ').trim().split(' ').slice(0, FIRST_WORDS).join(' ');

const joined = (v: unknown) => (Array.isArray(v) ? (v as NonNullable<SearchRow['note_tags']>) : []);

const asSearchRow = (r: ViewRow): SearchRow => ({
  id: r.id,
  title: text(r.title),
  body: text(r.body),
  updated_at: r.updated_at,
  pinned: r.pinned === true,
  note_tags: joined(r.note_tags),
  doc_tags: joined(r.doc_tags),
});

export interface LocalItems {
  results: SearchResult[];
  /** The question was embedded on this computer, so meaning took part. */
  meaning: boolean;
}

export interface LocalItemsOptions {
  embedMs?: number;
  signal?: AbortSignal;
  /** One workspace's notes and docs only; absent reads them all. */
  scope?: WorkspaceScope;
  /** One folder's notes and docs (subfolders included); absent reads the whole scope. */
  folder?: string | null;
}

const tableOf = (r: SearchResult): ContentTable => (r.kind === 'note' ? 'notes' : 'docs');

/**
 * Notes and docs for a query, ranked as the server's `search_all` does: exact words over
 * everything not in the trash (kept-out items too) fused with the closest piece of each item AI
 * may read. Pass the word results when the caller already has them for this query.
 */
export async function localSearchItems(
  query: string,
  limit: number,
  words?: SearchResult[],
  opts: LocalItemsOptions = {},
): Promise<LocalItems> {
  const copy = await ownCopy();
  // without the copy nothing can say which hits are in the scope
  if (!copy)
    return {
      results: opts.scope || opts.folder ? [] : (words ?? []).slice(0, limit),
      meaning: false,
    };
  const g = await gather(
    copy,
    query,
    opts.embedMs ?? QUERY_EMBED_MS,
    opts.signal,
    'palette',
    false,
    opts.scope ?? null,
    opts.folder ?? null,
  );
  const notes = g.rows.notes.filter((r) => r.trashed_at == null);
  const docs = g.rows.docs.filter((r) => r.trashed_at == null);
  // the caller's word hits were found without the scope: only rows of this scope may stay
  const allowed = new Set([
    ...notes.map((r) => keyOf('notes', r.id)),
    ...docs.map((r) => keyOf('docs', r.id)),
  ]);
  const byWords = (
    words ??
    searchRows(query, { notes: notes.map(asSearchRow), docs: docs.map(asSearchRow) }, SIDE_LIMIT)
  ).filter((r) => allowed.has(keyOf(tableOf(r), r.id)));
  if (!g.qvec) return { results: byWords.slice(0, limit), meaning: false };

  const best = new Map<string, { distance: number; content: string; table: ContentTable }>();
  for (const { p, distance } of withDistance(g)) {
    const k = keyOf(p.table, p.id);
    if (distance < (best.get(k)?.distance ?? Infinity)) {
      best.set(k, { distance, content: p.content, table: p.table });
    }
  }
  const near = closest(
    [...best].map(([key, b]) => ({ key, ...b })).sort((a, b) => a.key.localeCompare(b.key)),
  );
  const wordHit = new Map(byWords.map((r) => [keyOf(tableOf(r), r.id), r]));
  const nearHit = new Map(near.map((n) => [n.key, n]));
  const results: SearchResult[] = [];
  for (const f of fuse([...wordHit.keys()], [...nearHit.keys()])) {
    const found = wordHit.get(f.key);
    const hit = nearHit.get(f.key);
    const row = g.live.get(f.key);
    if (found) results.push({ ...found, rank: f.score });
    else if (hit && row) {
      results.push({
        ...toResult(hit.table === 'notes' ? 'note' : 'doc', asSearchRow(row), []),
        snippet: firstWords(hit.content),
        rank: f.score,
      });
    }
  }
  results.sort(
    (a, b) => b.rank - a.rank || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
  );
  return { results: results.slice(0, limit), meaning: true };
}
