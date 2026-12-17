import { noteBodyAsDoc } from '../docs/text';
import type { Note } from '../notes/types';
import type { LocalWrites } from '../sync/localWrites';

export interface Promoted {
  docId: string;
  /** False when the doc was made but the note could not be moved to trash: both stay. */
  noteTrashed: boolean;
  /** Restores the note with whatever the doc says now, then deletes the doc. */
  undo: () => Promise<void>;
}

/**
 * Makes a doc from a note and moves the note to the trash. `body` is the note's text when it is
 * open with edits not saved yet. If the note cannot be trashed, both stay (`noteTrashed` false).
 */
export function createPromote({ readRow, createRow, updateRow, removeRow }: LocalWrites) {
  return async function promote(note: Note, body: string | undefined): Promise<Promoted> {
    const row = await readRow('notes', note.id);
    if (!row) throw new Error('That note no longer exists');
    const saved = typeof row.body === 'string' ? row.body : '';
    const original = body ?? saved;
    const promoted = noteBodyAsDoc(original);
    const doc = await createRow('docs', {
      body: promoted,
      from_note_id: note.id,
      // the doc stays where the note was, in its folder too
      ...(typeof row.workspace_id === 'string' && { workspace_id: row.workspace_id }),
      ...(typeof row.folder_id === 'string' && { folder_id: row.folder_id }),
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
  };
}
