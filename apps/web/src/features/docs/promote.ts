import { promoteNoteToDoc } from '@cache/core';
import type { Note } from '@cache/core';
import { emitAppEvent } from '../../lib/appEvents';
import { toast } from '../../lib/toast';
import { afterMove } from '../notes/afterMove';
import { emitDocGone, flushOpenDoc } from './docBus';

/** `done`: the text is in a doc now. `failed`: it went nowhere, so the caller keeps it. */
export interface Outcome {
  done?: () => void;
  failed?: () => void;
}

interface Hooks {
  removeLocal: (id: string) => void;
  restoreLocal: (note: Note) => void;
  reload: () => Promise<void>;
}

/**
 * Makes a doc from a note and opens it. The note goes to the trash; Undo brings it back with
 * the doc's current text and deletes the doc. `body` is the note's text when it is open with
 * edits not saved yet. If the note cannot be trashed, both stay.
 */
export function makeDoc(
  note: Note,
  body: string | undefined,
  { removeLocal, restoreLocal, reload }: Hooks,
  outcome: Outcome = {},
) {
  removeLocal(note.id);
  const made = promoteNoteToDoc(note.id, body);
  made.then(
    ({ doc, noteTrashed, undo }) => {
      outcome.done?.();
      void reload();
      if (!noteTrashed) return toast('Could not reach the server');
      emitAppEvent({ type: 'open-doc', id: doc.id });
      toast('Moved to trash · 30 days to undo', {
        undo: () => {
          const undone = afterMove(made, async () => {
            await flushOpenDoc(doc.id);
            emitDocGone(doc.id);
            await undo();
          });
          void undone.then(reload, () => toast('Could not reach the server'));
        },
      });
    },
    () => {
      outcome.failed?.();
      // a reload would fail the same way and its own toast would hide this one
      restoreLocal(note);
      toast('Could not reach the server');
    },
  );
}
