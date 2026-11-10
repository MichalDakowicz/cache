import { useMemo } from 'react';
import { deleteDocOnLeave, deleteDocPermanently, restoreDoc, trashDoc } from '@cache/core';
import type { Doc } from '@cache/core';
import { toast } from '../../lib/toast';
import { afterMove } from '../notes/afterMove';
import type { DocsData } from './useDocs';

export interface DocActions {
  trash: (doc: Doc) => void;
  restore: (doc: Doc) => void;
  deleteForever: (doc: Doc) => void;
  copy: (doc: Doc) => void;
}

const FOREVER_SECONDS = 5;

/** Same as notes: every move is instant with an Undo toast, nothing asks "are you sure". */
export function useDocActions({ reload, removeLocal }: DocsData): DocActions {
  return useMemo(() => {
    const run = (work: Promise<unknown>) =>
      work.then(reload, () => {
        toast('Could not reach the server');
        void reload();
      });
    const move = (
      doc: Doc,
      to: () => Promise<unknown>,
      back: () => Promise<unknown>,
      text: string,
    ) => {
      removeLocal(doc.id);
      const moved = to();
      void run(moved);
      toast(text, { undo: () => void run(afterMove(moved, back)) });
    };
    return {
      trash: (doc) =>
        move(
          doc,
          () => trashDoc(doc.id),
          () => restoreDoc(doc.id),
          'Moved to trash · 30 days to undo',
        ),
      restore: (doc) =>
        move(
          doc,
          () => restoreDoc(doc.id),
          () => trashDoc(doc.id),
          'Moved back to docs',
        ),
      deleteForever: (doc) => {
        removeLocal(doc.id);
        let settled = false;
        const settle = () => {
          settled = true;
          clearTimeout(timer);
          window.removeEventListener('pagehide', fire);
        };
        // a reload inside the undo window must not leave the doc behind
        const fire = (e?: Event) => {
          if (settled) return;
          settle();
          if (e?.type === 'pagehide' && deleteDocOnLeave(doc.id)) return;
          void run(deleteDocPermanently(doc.id));
        };
        const timer = setTimeout(fire, FOREVER_SECONDS * 1000);
        window.addEventListener('pagehide', fire);
        toast('Deleted for good', {
          seconds: FOREVER_SECONDS,
          undo: () => {
            settle();
            void reload();
          },
        });
      },
      copy: (doc) => {
        void navigator.clipboard
          .writeText(doc.body)
          .then(() => toast('Doc copied'))
          .catch(() => toast('Allow clipboard access to copy'));
      },
    };
  }, [reload, removeLocal]);
}
