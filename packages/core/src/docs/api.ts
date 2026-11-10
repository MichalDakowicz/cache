import type { SupabaseClient } from '@supabase/supabase-js';
import { getClient } from '../auth';
import { sendKeepalive } from '../keepalive';
import { check } from '../request';
import { getNote, restore, trash, updateNote } from '../notes/api';
import { deriveTitle } from '../notes/text';
import { applyDocListOptions, DOC_SELECT, rowToDoc, type DocListQuery, type DocRow } from './query';
import { syncDocTags } from './tagSync';
import { noteBodyAsDoc } from './text';
import type { Doc, ListDocsOptions } from './types';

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
      .select(DOC_SELECT)
      .single(),
  );
  const doc = rowToDoc(row as unknown as DocRow);
  // The row exists now; a caller that never learns its id would create it again on retry.
  // Tags are rebuilt by the next save, so a failed sync must not fail the create.
  try {
    await syncDocTags(client, doc.id, input.body);
    return (await getDoc(doc.id)) ?? doc;
  } catch {
    return doc;
  }
}

/** The row is saved first so the text lands even when the tag sync fails; tags follow. */
export async function updateDoc(id: string, patch: { body: string }): Promise<Doc> {
  const saved = await patchRow(id, { body: patch.body, title: deriveTitle(patch.body) });
  try {
    await syncDocTags(getClient(), id, patch.body);
    return (await getDoc(id)) ?? saved;
  } catch {
    // tags are rebuilt by the next save
    return saved;
  }
}

/** Writes a doc's text while the page is closing (no tags, no answer). False: not sent. */
export function saveDocBodyOnLeave(id: string, body: string): boolean {
  return sendKeepalive('PATCH', 'docs', id, { body, title: deriveTitle(body) });
}

export const trashDoc = (id: string) => patchRow(id, { trashed_at: new Date().toISOString() });
export const restoreDoc = (id: string) => patchRow(id, { trashed_at: null });

export async function deleteDocPermanently(id: string): Promise<void> {
  check(await getClient().from('docs').delete().eq('id', id));
}

/** Deletes a doc while the page is closing. False: not sent, use deleteDocPermanently. */
export const deleteDocOnLeave = (id: string): boolean => sendKeepalive('DELETE', 'docs', id);

export interface Promoted {
  doc: Doc;
  /** False when the doc was made but the note could not be moved to trash: both stay. */
  noteTrashed: boolean;
  /** Restores the note with whatever the doc says now, then deletes the doc. */
  undo: () => Promise<void>;
}

/**
 * Makes a doc from a note (its #tags come along) and moves the note to trash. `body` is for a
 * note that is open with edits not saved yet.
 */
export async function promoteNoteToDoc(noteId: string, body?: string): Promise<Promoted> {
  const note = await getNote(noteId);
  if (!note) throw new Error('That note no longer exists');
  const original = body ?? note.body;
  const promoted = noteBodyAsDoc(original);
  const doc = await createDoc({ body: promoted, fromNoteId: noteId });
  const noteTrashed = await trash(noteId).then(
    () => true,
    () => false,
  );
  const undo = async () => {
    const current = await getDoc(doc.id);
    if (current) {
      // An untouched doc goes back as the note's own text, not with the heading added.
      const text = current.body === promoted ? original : current.body;
      if (text !== note.body) await updateNote(noteId, { body: text });
    }
    await restore(noteId);
    if (current) await deleteDocPermanently(doc.id);
  };
  return { doc, noteTrashed, undo };
}
