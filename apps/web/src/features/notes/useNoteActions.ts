import { useMemo } from 'react';
import { deleteNoteOnLeave } from '@cache/core';
import type { Note, Tint } from '@cache/core';
import { toast } from '../../lib/toast';
import { makeDoc } from '../docs/promote';
import { toggleKeepOut } from '../ai/keepOut';
import { hideRow, showRow } from '../sync/hiddenRows';
import { removeRow, updateRow } from '../sync/writes';
import { noteSavers } from './noteSavers';
import { afterMove } from '@cache/core';
import { restorePatch, stripImageTokens } from '@cache/core';
import { workspaceSnapshot } from '../workspaces/workspaceSnapshot';
import { failKind, toastSaveFailure } from './saveToast';

export interface NoteActions {
  pin: (note: Note) => void;
  tint: (note: Note, tint: Tint | null) => void;
  archive: (note: Note) => void;
  unarchive: (note: Note) => void;
  trash: (note: Note) => void;
  restore: (note: Note) => void;
  deleteForever: (note: Note) => void;
  copy: (note: Note) => void;
  keepOut: (note: Note) => void;
  /** Turns the note into a doc and opens it; `body` is its text when it has unsaved edits. */
  makeDoc: (note: Note, body?: string) => void;
}

const FOREVER_SECONDS = 5;

const run = (work: Promise<unknown>) => work.catch((e: unknown) => toastSaveFailure(failKind(e)));

/**
 * Every move is instant and comes with an Undo toast; nothing asks "are you sure". Each one is a
 * write to this device's queue, so it works without a connection and syncs when there is one.
 */
export function useNoteActions(): NoteActions {
  return useMemo(() => {
    const set = (id: string, patch: Record<string, unknown>) => updateRow('notes', id, patch);
    const move = (
      note: Note,
      to: Record<string, unknown>,
      back: Record<string, unknown>,
      text: string,
    ) => {
      const moved = set(note.id, to);
      void run(moved);
      toast(text, { undo: () => void run(afterMove(moved, () => set(note.id, back))) });
    };
    return {
      pin: (note) => {
        void run(set(note.id, { pinned: !note.pinned }));
        toast(note.pinned ? 'Unpinned' : 'Pinned');
      },
      tint: (note, tint) => void run(set(note.id, { tint })),
      archive: (note) =>
        move(note, { archived_at: new Date().toISOString() }, { archived_at: null }, 'Archived'),
      unarchive: (note) =>
        move(
          note,
          { archived_at: null },
          { archived_at: new Date().toISOString() },
          'Moved back to notes',
        ),
      trash: (note) =>
        move(
          note,
          { trashed_at: new Date().toISOString() },
          { trashed_at: null },
          'Moved to trash · 30 days to undo',
        ),
      restore: (note) => {
        const { to, back } = restorePatch(note, workspaceSnapshot().all);
        move(note, to, back, 'Moved back to notes');
      },
      deleteForever: (note) => {
        hideRow(note.id);
        let settled = false;
        const settle = () => {
          settled = true;
          clearTimeout(timer);
          removeEventListener('pagehide', go);
        };
        // also on pagehide, so a reload inside the undo window does not bring the note back
        const go = (e?: Event) => {
          if (settled) return;
          settle();
          if (e?.type === 'pagehide') deleteNoteOnLeave(note.id);
          void run(removeRow('notes', note.id).finally(() => showRow(note.id)));
        };
        const timer = setTimeout(go, FOREVER_SECONDS * 1000);
        addEventListener('pagehide', go);
        toast('Deleted for good', {
          seconds: FOREVER_SECONDS,
          undo: () => {
            settle();
            showRow(note.id);
          },
        });
      },
      keepOut: (note) => toggleKeepOut('notes', note.id, note.aiExcluded, (work) => void run(work)),
      makeDoc: (note, body) => {
        // unsaved text of this note (open or not) is what the doc must carry
        const saver = noteSavers.find(note.id);
        const text = body ?? saver?.peek() ?? undefined;
        makeDoc(note, text, {
          // forgotten only once the doc exists, and only if nothing newer was typed meanwhile
          done: () => text !== undefined && saver?.peek() === text && saver.discard(),
          failed: () => text !== undefined && saver && saver.peek() === null && saver.set(text),
        });
      },
      copy: (note) => {
        void navigator.clipboard
          .writeText(stripImageTokens(note.body))
          .then(() => toast('Note copied'))
          .catch(() => toast('Allow clipboard access to copy'));
      },
    };
  }, []);
}
