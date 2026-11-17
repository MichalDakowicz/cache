import { noteBodyAsDoc } from '@cache/core';
import type { Note } from '@cache/core';
import { toast } from '../../ui/Toast';
import { createRow, readRow, removeRow, updateRow } from '../sync/writes';
import { afterMove } from './afterMove';
import { failKind, toastSaveFailure } from './saveToast';

/** `body`: the note's text when it is open with edits not saved yet. */
async function promote(note: Note, body: string | undefined) {
  const row = await readRow('notes', note.id);
  if (!row) throw new Error('That note no longer exists');
  const saved = typeof row.body === 'string' ? row.body : '';
  const original = body ?? saved;
  const promoted = noteBodyAsDoc(original);
  const doc = await createRow('docs', {
    body: promoted,
    from_note_id: note.id,
    ai_excluded: row.ai_excluded === true || note.aiExcluded,
  });
  const noteTrashed = await updateRow('notes', note.id, {
    trashed_at: new Date().toISOString(),
  }).then(
    () => true,
    () => false,
  );
  const undo = async () => {
    const current = await readRow('docs', doc.id);
    if (current) {
      const now = typeof current.body === 'string' ? current.body : '';
      // an untouched doc goes back as the note's own text, not with the heading added
      const text = now === promoted ? original : now;
      if (text !== saved) await updateRow('notes', note.id, { body: text });
    }
    await updateRow('notes', note.id, { trashed_at: null });
    if (current) await removeRow('docs', doc.id);
  };
  return { noteTrashed, undo };
}

/**
 * Makes a doc from a note. The note goes to the trash; Undo brings it back with the doc's current
 * text and deletes the doc. If the note cannot be trashed, both stay. The doc shows on the web;
 * the phone has no Docs yet.
 */
export function makeDoc(note: Note, body?: string, onDone?: () => void): void {
  const made = promote(note, body);
  made.then(
    ({ noteTrashed, undo }) => {
      onDone?.();
      if (!noteTrashed) return toastSaveFailure('local');
      toast('Moved to trash · 30 days to undo', {
        undo: () => void afterMove(made, undo).catch((e: unknown) => toastSaveFailure(failKind(e))),
      });
    },
    (e: unknown) => toastSaveFailure(failKind(e)),
  );
}
