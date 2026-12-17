import type { SupabaseClient } from '@supabase/supabase-js';
import { getClient } from '../auth';
import { sendKeepalive } from '../keepalive';
import { sweepGoneImages } from '../images/gone';
import { check } from '../request';
import { parseChecklist } from './checklist';
import { applyListOptions, NOTE_SELECT, rowToNote, type ListQuery, type NoteRow } from './query';
import { reminderFromBody } from './remind';
import { syncTags } from './tagSync';
import { deriveNoteTitle } from './text';
import type { ListNotesOptions, Note, NotePatch, Tint } from './types';

async function noteIdsWithTag(client: SupabaseClient, tag: string): Promise<string[]> {
  const rows = check(
    await client
      .from('note_tags')
      .select('note_id, tags!inner(name)')
      .eq('tags.name', tag.replace(/^#/, '').toLowerCase()),
  );
  return (rows as unknown as { note_id: string }[]).map((r) => r.note_id);
}

export async function listNotes(options: ListNotesOptions): Promise<Note[]> {
  const client = getClient();
  const base = client.from('notes').select(NOTE_SELECT) as unknown as ListQuery;
  let q = applyListOptions(base, options);
  if (options.tag) {
    const ids = await noteIdsWithTag(client, options.tag);
    if (!ids.length) return [];
    q = q.in('id', ids);
  }
  return (check(await q) as unknown as NoteRow[]).map(rowToNote);
}

export async function getNote(id: string): Promise<Note | null> {
  const row = check(await getClient().from('notes').select(NOTE_SELECT).eq('id', id).maybeSingle());
  return row ? rowToNote(row as unknown as NoteRow) : null;
}

async function patchRow(id: string, patch: Record<string, unknown>): Promise<Note> {
  const client = getClient();
  const row = check(
    await client.from('notes').update(patch).eq('id', id).select(NOTE_SELECT).single(),
  );
  return rowToNote(row as unknown as NoteRow);
}

/**
 * Tags are derived from the body, so a failed sync must never fail the save around it: the row
 * is already there, and the next edit syncs again. One retry covers a dropped request.
 */
async function trySyncTags(client: SupabaseClient, id: string, body: string): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await syncTags(client, id, body);
      return true;
    } catch {
      // retried once, then left for the next edit
    }
  }
  return false;
}

export async function createNote(input: { body: string }): Promise<Note> {
  const client = getClient();
  const row = check(
    await client
      .from('notes')
      .insert({
        body: input.body,
        title: deriveNoteTitle(input.body),
        kind: parseChecklist(input.body).length ? 'checklist' : 'text',
        remind_at: reminderFromBody(input.body),
      })
      .select(NOTE_SELECT)
      .single(),
  );
  const created = rowToNote(row as unknown as NoteRow);
  // the row exists from here on: whatever goes wrong next, the caller must get its id back
  if (!(await trySyncTags(client, created.id, input.body))) return created;
  try {
    return (await getNote(created.id)) ?? created;
  } catch {
    return created;
  }
}

/** The row is saved first so the text lands even when the tag sync fails; tags follow. */
export async function updateNote(id: string, patch: NotePatch): Promise<Note> {
  const row: Record<string, unknown> = {};
  if (patch.body !== undefined) {
    row.body = patch.body;
    row.title = patch.title ?? deriveNoteTitle(patch.body);
  } else if (patch.title !== undefined) {
    row.title = patch.title;
  }
  if (patch.remindAt !== undefined) row.remind_at = patch.remindAt;
  const saved = await patchRow(id, row);
  if (patch.body === undefined || !(await trySyncTags(getClient(), id, patch.body))) return saved;
  try {
    return (await getNote(id)) ?? saved;
  } catch {
    return saved;
  }
}

export const setPinned = (id: string, pinned: boolean) => patchRow(id, { pinned });
export const setTint = (id: string, tint: Tint | null) => patchRow(id, { tint });
export const archive = (id: string) => patchRow(id, { archived_at: new Date().toISOString() });
export const unarchive = (id: string) => patchRow(id, { archived_at: null });
export const trash = (id: string) => patchRow(id, { trashed_at: new Date().toISOString() });
export const restore = (id: string) => patchRow(id, { trashed_at: null });

export async function deletePermanently(id: string): Promise<void> {
  check(await getClient().from('notes').delete().eq('id', id));
}

/** Deletes a note while the page is closing. False: not sent, use deletePermanently. */
export const deleteNoteOnLeave = (id: string): boolean => sendKeepalive('DELETE', 'notes', id);

let purgeRun: Promise<number> | null = null;

/**
 * Deletes notes and docs that have been in the trash over 30 days, on the server's clock, then
 * the files of images that are gone with them (or out of their text for 30 days). Returns how
 * many notes and docs went. Runs once per app load: later calls share the first result.
 */
export function purgeTrash(): Promise<number> {
  purgeRun ??= (async () => {
    const n = check(await getClient().rpc('purge_trash')) as unknown as number;
    // a sweep that fails is done by the next app load; the rows keep track of the files
    await sweepGoneImages().catch(() => undefined);
    return n;
  })().catch((e: unknown) => {
    purgeRun = null;
    throw e;
  });
  return purgeRun;
}
