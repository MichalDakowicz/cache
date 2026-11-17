import { createPromote, type Note } from '@cache/core';
import { emitAppEvent } from '../../lib/appEvents';
import { toast } from '../../lib/toast';
import { afterMove } from '@cache/core';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { createRow, readRow, removeRow, updateRow } from '../sync/writes';
import { emitDocGone, flushOpenDoc } from './docBus';

/** `done`: the text is in a doc now. `failed`: it went nowhere, so the caller keeps it. */
export interface Outcome {
  done?: () => void;
  failed?: () => void;
}

const promote = createPromote({ createRow, readRow, updateRow, removeRow });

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
