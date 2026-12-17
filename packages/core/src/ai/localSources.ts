import {
  headingLine,
  snippetOf,
  type Item,
  type PieceRow,
} from '../../../../supabase/functions/ai/askText';
import { parseFolder } from '../folders/model';
import { folderFilter } from '../folders/scope';
import { settleFolderRow } from '../folders/settle';
import type { ContentTable } from '../sync/types';
import {
  inScope,
  liveWorkspaces,
  parseWorkspace,
  settleRow,
  type WorkspaceScope,
} from '../workspaces/model';
import { ownCopy } from './own/copy';
import type { LocalPiece } from './own/pieces';
import type { Source } from './types';

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

export const tableOf = (kind: 'note' | 'doc'): ContentTable => (kind === 'note' ? 'notes' : 'docs');

/** The pieces as the prompt helpers of the server's `ai` function know them. */
export const asPieceRows = (pieces: LocalPiece[]): PieceRow[] =>
  pieces.map((p) => ({
    kind: p.table === 'notes' ? 'note' : 'doc',
    id: p.id,
    title: p.title,
    heading: p.heading,
    content: p.content,
    chunk: p.chunk,
    score: p.score,
  }));

/** "Searched N notes and docs": what the server counts, so not the trash and not kept-out items. */
export async function localTotal(
  scope: WorkspaceScope = null,
  folder: string | null = null,
): Promise<number> {
  const copy = await ownCopy();
  if (!copy) return 0;
  const [notes, docs, spaces, folderRows] = await Promise.all([
    copy.rows('notes'),
    copy.rows('docs'),
    copy.rows('workspaces'),
    copy.rows('folders'),
  ]);
  const folders = folderRows.map(parseFolder);
  const inFolder = folderFilter(folder, folders);
  const parsed = spaces.map(parseWorkspace);
  const alive = liveWorkspaces(spaces);
  return [...notes, ...docs]
    .map((r) => settleFolderRow(settleRow(r, parsed), folders))
    .filter(
      (r) =>
        r.trashed_at == null && r.ai_excluded !== true && inScope(r, scope, alive) && inFolder(r),
    ).length;
}

/** True when the note or doc a question is "about" is kept out of AI. */
export async function aboutKeptOut(kind: 'note' | 'doc', id: string): Promise<boolean> {
  const copy = await ownCopy();
  const rows = copy ? await copy.rows(tableOf(kind)) : [];
  return rows.some((r) => r.id === id && r.ai_excluded === true);
}

/** The sources as the thread draws them; a doc's line comes from its heading in the doc's text. */
export async function describeLocal(items: Item[]): Promise<Source[]> {
  const best = items.map((i) => i.pieces[0]!);
  const copy = await ownCopy();
  const docs = new Map<string, string>();
  if (copy && best.some((p) => p.kind === 'doc' && p.heading)) {
    for (const r of await copy.rows('docs')) docs.set(r.id, text(r.body));
  }
  return best.map((p, i) => ({
    n: i + 1,
    kind: p.kind,
    id: p.id,
    title: p.title,
    heading: p.heading,
    snippet: snippetOf(p.content),
    line: p.kind === 'doc' ? headingLine(docs.get(p.id) ?? '', p.heading) : null,
  }));
}
