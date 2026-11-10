import { useMemo } from 'react';
import {
  archive,
  deletePermanently,
  restore,
  setPinned,
  setTint,
  trash,
  unarchive,
} from '@cache/core';
import type { Note, Tint } from '@cache/core';
import { toast } from '../../lib/toast';
import { makeDoc } from '../docs/promote';
import { afterMove } from './afterMove';
import type { NotesData } from './useNotes';

export interface NoteActions {
  pin: (note: Note) => void;
  tint: (note: Note, tint: Tint | null) => void;
  archive: (note: Note) => void;
  unarchive: (note: Note) => void;
  trash: (note: Note) => void;
  restore: (note: Note) => void;
  deleteForever: (note: Note) => void;
  copy: (note: Note) => void;
  /** Turns the note into a doc and opens it; `body` is its text when it has unsaved edits. */
  makeDoc: (note: Note, body?: string) => void;
}

const FOREVER_SECONDS = 5;

/** Every move is instant and comes with an Undo toast; nothing asks "are you sure". */
export function useNoteActions(data: NotesData): NoteActions {
  const { reload, patchLocal, removeLocal } = data;
  return useMemo(() => {
    const fail = () => {
      toast('Could not reach the server');
      void reload();
    };
    const run = (work: Promise<unknown>) => work.then(reload, fail);
    const move = (
      note: Note,
      to: () => Promise<unknown>,
      back: () => Promise<unknown>,
      text: string,
    ) => {
      removeLocal(note.id);
      const moved = to();
      void run(moved);
      toast(text, { undo: () => void run(afterMove(moved, back)) });
    };
    return {
      pin: (note) => {
        patchLocal(note.id, { pinned: !note.pinned });
        void run(setPinned(note.id, !note.pinned));
        toast(note.pinned ? 'Unpinned' : 'Pinned');
      },
      tint: (note, tint) => {
        patchLocal(note.id, { tint });
        void run(setTint(note.id, tint));
      },
      archive: (note) =>
        move(
          note,
          () => archive(note.id),
          () => unarchive(note.id),
          'Archived',
        ),
      unarchive: (note) =>
        move(
          note,
          () => unarchive(note.id),
          () => archive(note.id),
          'Moved back to notes',
        ),
      trash: (note) =>
        move(
          note,
          () => trash(note.id),
          () => restore(note.id),
          'Moved to trash · 30 days to undo',
        ),
      restore: (note) =>
        move(
          note,
          () => restore(note.id),
          () => trash(note.id),
          'Moved back to notes',
        ),
      deleteForever: (note) => {
        removeLocal(note.id);
        let settled = false;
        const settle = () => {
          settled = true;
          clearTimeout(timer);
          removeEventListener('pagehide', go);
        };
        // also on pagehide, so a reload inside the undo window does not bring the note back
        const go = () => {
          if (settled) return;
          settle();
          void run(deletePermanently(note.id));
        };
        const timer = setTimeout(go, FOREVER_SECONDS * 1000);
        addEventListener('pagehide', go);
        toast('Deleted for good', {
          seconds: FOREVER_SECONDS,
          undo: () => {
            settle();
            void reload();
          },
        });
      },
      makeDoc: (note, body) => makeDoc(note, body, { removeLocal, reload }),
      copy: (note) => {
        void navigator.clipboard
          .writeText(note.body)
          .then(() => toast('Note copied'))
          .catch(() => toast('Allow clipboard access to copy'));
      },
    };
  }, [reload, patchLocal, removeLocal]);
}
