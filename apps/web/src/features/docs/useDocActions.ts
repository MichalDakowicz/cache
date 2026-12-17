import { useMemo } from 'react';
import { deleteDocOnLeave } from '@cache/core';
import type { Doc } from '@cache/core';
import { toast } from '../../lib/toast';
import { toggleKeepOut } from '../ai/keepOut';
import { afterMove } from '@cache/core';
import { restorePatch, stripImageTokens } from '@cache/core';
import { workspaceSnapshot } from '../workspaces/workspaceSnapshot';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { hideRow, showRow } from '../sync/hiddenRows';
import { removeRow, updateRow } from '../sync/writes';

export interface DocActions {
  trash: (doc: Doc) => void;
  restore: (doc: Doc) => void;
  deleteForever: (doc: Doc) => void;
  copy: (doc: Pick<Doc, 'body'>) => void;
  keepOut: (doc: Doc) => void;
}

const FOREVER_SECONDS = 5;

const run = (work: Promise<unknown>) => work.catch((e: unknown) => toastSaveFailure(failKind(e)));

/** Same as notes: every move is instant with an Undo toast, nothing asks "are you sure". */
export function useDocActions(): DocActions {
  return useMemo(() => {
    const set = (id: string, patch: Record<string, unknown>) => updateRow('docs', id, patch);
    const move = (
      doc: Doc,
      to: Record<string, unknown>,
      back: Record<string, unknown>,
      text: string,
    ) => {
      const moved = set(doc.id, to);
      void run(moved);
      toast(text, { undo: () => void run(afterMove(moved, () => set(doc.id, back))) });
    };
    return {
      trash: (doc) =>
        move(
          doc,
          { trashed_at: new Date().toISOString() },
          { trashed_at: null },
          'Moved to trash · 30 days to undo',
        ),
      restore: (doc) => {
        const { to, back } = restorePatch(doc, workspaceSnapshot().all);
        move(doc, to, back, 'Moved back to docs');
      },
      deleteForever: (doc) => {
        hideRow(doc.id);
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
          if (e?.type === 'pagehide') deleteDocOnLeave(doc.id);
          void run(removeRow('docs', doc.id).finally(() => showRow(doc.id)));
        };
        const timer = setTimeout(fire, FOREVER_SECONDS * 1000);
        window.addEventListener('pagehide', fire);
        toast('Deleted for good', {
          seconds: FOREVER_SECONDS,
          undo: () => {
            settle();
            showRow(doc.id);
          },
        });
      },
      keepOut: (doc) => toggleKeepOut('docs', doc.id, doc.aiExcluded, (work) => void run(work)),
      copy: (doc) => {
        void navigator.clipboard
          .writeText(stripImageTokens(doc.body))
          .then(() => toast('Doc copied'))
          .catch(() => toast('Allow clipboard access to copy'));
      },
    };
  }, []);
}
