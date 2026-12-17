import { afterMove, createKeepOutToggle, restorePatch, stripImageTokens, type Doc } from '@cache/core';
import { createSettleGroup } from '../../lib/settleGroup';
import { onAppState } from '../../native/appState';
import { copyToClipboard } from '../../native/clipboard';
import { toast } from '../../ui/Toast';
import { run } from '../notes/saveToast';
import { onForget } from '../sync/forgetHooks';
import { hideRow, showRow } from '../sync/hiddenRows';
import { removeRow, updateRow } from '../sync/writes';
import { openMoveSheet } from '../workspaces/workspaceSheets';
import { workspaceSnapshot } from '../workspaces/workspaceSnapshot';

const FOREVER_SECONDS = 5;

const set = (id: string, patch: Record<string, unknown>) => updateRow('docs', id, patch);

/** A move is instant and comes with an Undo toast; each one is a write to this phone's queue. */
function moveDoc(
  doc: Doc,
  to: Record<string, unknown>,
  back: Record<string, unknown>,
  text: string,
): void {
  const moved = set(doc.id, to);
  void run(moved);
  toast(text, { undo: () => void run(afterMove(moved, () => set(doc.id, back))) });
}

export const trashDoc = (doc: Doc): void =>
  moveDoc(
    doc,
    { trashed_at: new Date().toISOString() },
    { trashed_at: null },
    'Moved to trash · 30 days to undo',
  );

export function restoreDoc(doc: Doc): void {
  // back to its own workspace, or Main when that one is deleted
  const { to, back } = restorePatch(doc, workspaceSnapshot().all);
  moveDoc(doc, to, back, 'Moved back to docs');
}

/** The deletes still inside their Undo window. */
const waiting = createSettleGroup();
let watching = false;

const settleOnBackground = (): void => {
  if (watching) return;
  watching = true;
  onAppState((active) => active || waiting.settleAll());
};

onForget(() => waiting.dropAll());

/** Out of every list at once; the delete itself waits out the Undo window. */
export function deleteDocForever(doc: Doc): void {
  hideRow(doc.id);
  settleOnBackground();
  let settled = false;
  const settle = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    leave();
    void run(removeRow('docs', doc.id).finally(() => showRow(doc.id)));
  };
  const timer = setTimeout(settle, FOREVER_SECONDS * 1000);
  const leave = waiting.add(settle, () => {
    settled = true;
    clearTimeout(timer);
  });
  toast('Deleted for good', {
    seconds: FOREVER_SECONDS,
    undo: () => {
      settled = true;
      clearTimeout(timer);
      leave();
      showRow(doc.id);
    },
  });
}

const toggleKeepOut = createKeepOutToggle({ updateRow, toast });

/** Turning it on says so with an Undo; turning it off just says AI can read it again. */
export const keepDocOut = (doc: Doc): void =>
  toggleKeepOut('docs', doc.id, doc.aiExcluded, (work) => void run(work));

export const copyDoc = (doc: Pick<Doc, 'body'>): void => {
  void copyToClipboard(stripImageTokens(doc.body)).then((ok) => ok && toast('Doc copied'));
};

export const moveDocToWorkspace = (doc: Pick<Doc, 'id'>): void => openMoveSheet('docs', doc.id);
