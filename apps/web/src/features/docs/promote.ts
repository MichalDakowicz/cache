import { noteBodyAsDoc } from '@cache/core';
import type { Note } from '@cache/core';
import { emitAppEvent } from '../../lib/appEvents';
import { toast } from '../../lib/toast';
import { afterMove } from '../notes/afterMove';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { createRow, readRow, removeRow, updateRow } from '../sync/writes';
import { emitDocGone, flushOpenDoc } from './docBus';

/** `done`: the text is in a doc now. `failed`: it went nowhere, so the caller keeps it. */
export interface Outcome {
  done?: () => void;
  failed?: () => void;
}

interface Promoted {
  docId: string;
  /** False when the doc was made but the note could not be moved to trash: both stay. */
  noteTrashed: boolean;
  /** Restores the note with whatever the doc says now, then deletes the doc. */
  undo: () => Promise<void>;
}

async function promote(note: Note, body: string | undefined): Promise<Promoted> {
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
      // An untouched doc goes back as the note's own text, not with the heading added.
      const text = now === promoted ? original : now;
      if (text !== saved) await updateRow('notes', note.id, { body: text });
    }
    await updateRow('notes', note.id, { trashed_at: null });
    if (current) await removeRow('docs', doc.id);
  };
  return { docId: doc.id, noteTrashed, undo };
}

/**
 * Makes a doc from a note and opens it. The note goes to the trash; Undo brings it back with
 * the doc's current text and deletes the doc. `body` is the note's text when it is open with
 * edits not saved yet. If the note cannot be trashed, both stay.
 */
export function makeDoc(note: Note, body: string | undefined, outcome: Outcome = {}) {
  const made = promote(note, body);
  made.then(
    ({ docId, noteTrashed, undo }) => {
      outcome.done?.();
      if (!noteTrashed) return toastSaveFailure('local');
      emitAppEvent({ type: 'open-doc', id: docId });
      toast('Moved to trash · 30 days to undo', {
        undo: () => {
          const undone = afterMove(made, async () => {
            await flushOpenDoc(docId);
            emitDocGone(docId);
            await undo();
          });
          void undone.catch((e: unknown) => toastSaveFailure(failKind(e)));
        },
      });
    },
    (e: unknown) => {
      outcome.failed?.();
      toastSaveFailure(failKind(e));
    },
  );
}
