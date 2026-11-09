import type { SupabaseClient } from '@supabase/supabase-js';
import { getClient } from '../auth';
import { getNote, trash } from '../notes/api';
import { trashCutoff } from '../notes/query';
import { deriveTitle } from '../notes/text';
import { applyDocListOptions, DOC_SELECT, rowToDoc, type DocListQuery, type DocRow } from './query';
import { syncDocTags } from './tagSync';
import { noteBodyAsDoc } from './text';
import type { Doc, ListDocsOptions } from './types';

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

async function docIdsWithTag(client: SupabaseClient, tag: string): Promise<string[]> {
  const rows = check(
    await client
      .from('doc_tags')
      .select('doc_id, tags!inner(name)')
      .eq('tags.name', tag.replace(/^#/, '').toLowerCase()),
  );
  return (rows as unknown as { doc_id: string }[]).map((r) => r.doc_id);
}

export async function listDocs(options: ListDocsOptions): Promise<Doc[]> {
  const client = getClient();
  const base = client.from('docs').select(DOC_SELECT) as unknown as DocListQuery;
  let q = applyDocListOptions(base, options);
  if (options.tag) {
    const ids = await docIdsWithTag(client, options.tag);
    if (!ids.length) return [];
    q = q.in('id', ids);
  }
  return (check(await q) as unknown as DocRow[]).map(rowToDoc);
}

export async function getDoc(id: string): Promise<Doc | null> {
  const row = check(await getClient().from('docs').select(DOC_SELECT).eq('id', id).maybeSingle());
  return row ? rowToDoc(row as unknown as DocRow) : null;
}

async function patchRow(id: string, patch: Record<string, unknown>): Promise<Doc> {
  const row = check(
    await getClient().from('docs').update(patch).eq('id', id).select(DOC_SELECT).single(),
  );
  return rowToDoc(row as unknown as DocRow);
}

export async function createDoc(input: { body: string; fromNoteId?: string }): Promise<Doc> {
  const client = getClient();
  const row = check(
    await client
      .from('docs')
      .insert({
        body: input.body,
        title: deriveTitle(input.body),
        from_note_id: input.fromNoteId ?? null,
      })
      .select('id')
      .single(),
  );
  const { id } = row as { id: string };
  await syncDocTags(client, id, input.body);
  return (await getDoc(id)) as Doc;
}

/** Tags are synced before the row update so realtime listeners refetch the final state. */
export async function updateDoc(id: string, patch: { body: string }): Promise<Doc> {
  await syncDocTags(getClient(), id, patch.body);
  return patchRow(id, { body: patch.body, title: deriveTitle(patch.body) });
}

export const trashDoc = (id: string) => patchRow(id, { trashed_at: new Date().toISOString() });
export const restoreDoc = (id: string) => patchRow(id, { trashed_at: null });

export async function deleteDocPermanently(id: string): Promise<void> {
  check(await getClient().from('docs').delete().eq('id', id));
}

/** Returns how many docs were removed. */
export async function purgeTrashedDocsOlderThan30Days(now: Date = new Date()): Promise<number> {
  const rows = check(
    await getClient().from('docs').delete().lt('trashed_at', trashCutoff(now)).select('id'),
  );
  return (rows as unknown[] | null)?.length ?? 0;
}

/**
 * Makes a doc from a note (its #tags come along) and moves the note to trash. `body` is for a
 * note that is open with edits not saved yet. To undo: restore the note, delete the doc.
 */
export async function promoteNoteToDoc(noteId: string, body?: string): Promise<Doc> {
  const note = await getNote(noteId);
  if (!note) throw new Error('That note no longer exists');
  const doc = await createDoc({ body: noteBodyAsDoc(body ?? note.body), fromNoteId: noteId });
  await trash(noteId);
  return doc;
}
