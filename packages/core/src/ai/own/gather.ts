import { parseFolder } from '../../folders/model';
import { folderFilter } from '../../folders/scope';
import { settleFolderRow } from '../../folders/settle';
import type { PieceRecord } from '../../sync/pieceStore';
import type { ContentTable, ViewRow } from '../../sync/types';
import {
  inScope,
  liveWorkspaces,
  parseWorkspace,
  settleRow,
  type WorkspaceScope,
} from '../../workspaces/model';
import { loadVectors } from './cache';
import { chunkScope } from './chunks';
import { canonicalModel } from './client';
import type { OwnCopy } from './copy';
import { embedQuery, type QueryKind } from './embedQuery';
import { readOwnOllama } from './settings';
import { cosineDistance } from './vectors';

export const keyOf = (table: ContentTable, id: string): string => `${table}:${id}`;

export type WordPiece = Omit<PieceRecord, 'vector'>;

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

export interface Gathered {
  /** Rows AI may read: not in the trash, not kept out. Checked now, so a flag that just flipped counts. */
  live: Map<string, ViewRow>;
  /** Synced pieces (with vectors) of rows whose text is what they were made from, for this device's search model. */
  pieces: PieceRecord[];
  /**
   * What words search reads: those same pieces, and for every other live row (no synced pieces yet,
   * edited since, other model) pieces cut here from its text the way the server cuts them.
   */
  wordPieces: WordPiece[];
  /** The question as a unit vector; null when meaning could not be used. */
  qvec: Float32Array | null;
  rows: Record<ContentTable, ViewRow[]>;
}

export async function gather(
  copy: OwnCopy,
  query: string,
  embedMs: number,
  signal: AbortSignal | undefined,
  kind: QueryKind = 'palette',
  /** Ask and Research read words from pieces cut here; Ctrl K and Find never use them. */
  needWords = true,
  /** One workspace's items only; null reads them all. */
  scope: WorkspaceScope = null,
  /** One folder's items only (subfolders included); null reads the whole scope. */
  folder: string | null = null,
): Promise<Gathered> {
  const [allNotes, allDocs, spaces, folderRows, vectors] = await Promise.all([
    copy.rows('notes'),
    copy.rows('docs'),
    copy.rows('workspaces'),
    copy.rows('folders'),
    loadVectors(copy.store),
  ]);
  // a workspace delete that has not come back from the server yet already moved or trashed its items
  const parsed = spaces.map(parseWorkspace);
  const alive = liveWorkspaces(spaces);
  const folders = folderRows.map(parseFolder);
  const inFolder = folderFilter(folder, folders);
  const pick = (rows: ViewRow[]) =>
    rows
      .map((r) => settleFolderRow(settleRow(r, parsed), folders))
      .filter((r) => inScope(r, scope, alive) && inFolder(r));
  const notes = pick(allNotes);
  const docs = pick(allDocs);
  const live = new Map<string, ViewRow>();
  for (const [table, rows] of [
    ['notes', notes],
    ['docs', docs],
  ] as const) {
    for (const r of rows) {
      if (r.trashed_at == null && r.ai_excluded !== true) live.set(keyOf(table, r.id), r);
    }
  }
  const model = canonicalModel(readOwnOllama().searchModel ?? '');
  const byItem = new Map<string, PieceRecord[]>();
  for (const p of vectors.pieces) {
    const k = keyOf(p.table, p.id);
    if (!live.has(k)) continue;
    const list = byItem.get(k);
    if (list) list.push(p);
    else byItem.set(k, [p]);
  }
  const chunks = chunkScope(copy.store);
  chunks.keep(new Set(live.keys()));
  const pieces: PieceRecord[] = [];
  const wordPieces: WordPiece[] = [];
  for (const [k, r] of live) {
    const table = k.startsWith('notes:') ? 'notes' : 'docs';
    const title = text(r.title);
    const body = text(r.body);
    const mark = vectors.items.get(k);
    const synced = byItem.get(k);
    if (
      mark &&
      synced?.length &&
      mark.model === model &&
      mark.hash === (await chunks.hash(k, title, body))
    ) {
      pieces.push(...synced);
      wordPieces.push(...synced);
      continue;
    }
    if (!needWords) continue;
    chunks
      .pieces(k, title, body)
      .forEach((c, chunk) =>
        wordPieces.push({ table, id: r.id, chunk, heading: c.heading, content: c.content }),
      );
  }
  const qvec = pieces.length ? await embedQuery(query, embedMs, signal, kind) : null;
  return { live, pieces, wordPieces, qvec, rows: { notes, docs } };
}

/** Every piece with its distance to the question; empty without a question vector. */
export function withDistance(g: Gathered): { p: PieceRecord; distance: number }[] {
  const q = g.qvec;
  return q ? g.pieces.map((p) => ({ p, distance: cosineDistance(q, p.vector) })) : [];
}
