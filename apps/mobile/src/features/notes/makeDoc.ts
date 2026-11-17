import { afterMove, createPromote, type Note } from '@cache/core';
import { toast } from '../../ui/Toast';
import { createRow, readRow, removeRow, updateRow } from '../sync/writes';
import { failKind, toastSaveFailure } from './saveToast';

const promote = createPromote({ createRow, readRow, removeRow, updateRow });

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
