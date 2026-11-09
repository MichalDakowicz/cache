import { deleteDocPermanently, promoteNoteToDoc, restore } from '@cache/core';
import type { Note } from '@cache/core';
import { emitAppEvent } from '../../lib/appEvents';
import { toast } from '../../lib/toast';
import { emitDocGone } from './docBus';

interface Hooks {
  removeLocal: (id: string) => void;
  reload: () => Promise<void>;
}

/**
 * Makes a doc from a note and opens it. The note goes to the trash; Undo brings it back and
 * deletes the doc. `body` is the note's text when it is open with edits not saved yet.
 */
export function makeDoc(note: Note, body: string | undefined, { removeLocal, reload }: Hooks) {
  removeLocal(note.id);
  promoteNoteToDoc(note.id, body).then(
    (doc) => {
      void reload();
      emitAppEvent({ type: 'open-doc', id: doc.id });
      toast('Moved to trash · 30 days to undo', {
        undo: () => {
          emitDocGone(doc.id);
          void Promise.all([restore(note.id), deleteDocPermanently(doc.id)]).then(reload, () =>
            toast('Could not reach the server'),
          );
        },
      });
    },
    () => {
      toast('Could not reach the server');
      void reload();
    },
  );
}
