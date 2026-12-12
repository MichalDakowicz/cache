import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isEmptyDoc,
  settleKeptDraft as settleDraft,
  type Base,
} from '@cache/core';
import { createDebouncedSaver } from '../../lib/debouncedSaver';
import { draftStart } from '../../lib/draftStart';
import { onAppState } from '../../native/appState';
import { copyToClipboard } from '../../native/clipboard';
import { isOpen } from '../lock/lockStore';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { rowDraftDeps } from '../sync/draftDeps';
import { clearDocDraft, readDocDraft, writeDocDraft } from '../sync/drafts';
import { onFlush } from '../sync/flushRegistry';
import { isForgotten } from '../sync/syncInstance';
import { createRow, readRow, updateRow } from '../sync/writes';
import { newItemPlace } from '../workspaces/newItemPlace';

const SAVE_DELAY = 300;

export interface UseDocSaveOptions {
  /** Existing doc id, or null for a new unsaved doc. */
  id: string | null;
  /** Stored doc body, or initial body for a new doc. */
  initialBody: string;
  /** Version of the doc the editor opened on (`docBaseOf(doc)`), or null for a new doc. */
  base: Base | null;
  /** Initial updatedAt ISO string (empty for a new doc). */
  initialEditedAt?: string;
  /** Called once when a new doc is created on its first non-empty save. */
  onCreated?: (id: string) => void;
}

export interface DocSave {
  /** The body the editor must start with (restored draft wins over stored body). */
  start: string;
  /** Current doc id; null until a new doc's first non-empty save lands. */
  docId: string | null;
  editedAt: string;
  setEditedAt: (iso: string) => void;
  /** Queue a body edit: writes the encrypted draft and debounces the save (300 ms). */
  change: (body: string) => void;
  /** Flush any pending save immediately (Back, background, unmount). */
  flush: () => Promise<void>;
  /** Update the version base after conflict resolution or remote update. */
  rebase: (next: Base | null) => void;
  /** Record that the stored copy now holds `body` so it is not re-saved. */
  known: (body: string) => void;
  busy: () => boolean;
  base: () => Base | null;
  /** The last body this editor sent to be saved. */
  mine: () => string;
}

function startOf(
  id: string | null,
  initialBody: string,
  base: Base | null,
): { body: string; base: Base | null; restored: boolean } {
  if (!id) return { body: initialBody, base: null, restored: false };
  const draft = readDocDraft(id);
  const stored = { body: initialBody, base };
  const start = draftStart(draft, stored);
  if (start.kind === 'restore') return { body: start.body, base: start.base, restored: true };
  if (draft) clearDocDraft(id);
  return { ...stored, restored: false };
}

/**
 * Autosave for an open doc, mirroring the phone note save path (300 ms debounce, encrypted drafts,
 * flush on Back / background / unmount, failure toasts) and the web's new-doc semantics (created on
 * the first non-empty save in the workspace open when the editor opened; title and doc_tags derived
 * by the sync engine).
 */
export function useDocSave({
  id: initialId,
  initialBody,
  base: initialBase,
  initialEditedAt = '',
  onCreated,
}: UseDocSaveOptions): DocSave {
  const [start] = useState(() => startOf(initialId, initialBody, initialBase));
  const [docId, setDocId] = useState<string | null>(initialId);
  const [editedAt, setEditedAt] = useState(initialEditedAt);
  // a new doc lands in the workspace that was open when the editor opened
  const [place] = useState(() => (initialId ? {} : newItemPlace()));

  const idRef = useRef<string | null>(initialId);
  const baseRef = useRef<Base | null>(start.base);
  const bodyRef = useRef<string>(start.body);
  const mineRef = useRef<string>(start.body);
  const liveRef = useRef(true);
  const onCreatedRef = useRef(onCreated);
  onCreatedRef.current = onCreated;

  const saver = useMemo(
    () =>
      createDebouncedSaver(
        async (body) => {
          if (idRef.current) {
            const currentId = idRef.current;
            mineRef.current = body;
            await updateRow('docs', currentId, { body }, baseRef.current);
            const row = await readRow('docs', currentId);
            if (row && liveRef.current) setEditedAt(row.updated_at);
            settleDraft(
              rowDraftDeps('docs', currentId),
              `doc:${currentId}`,
              () => readDocDraft(currentId)?.body === body,
              () => clearDocDraft(currentId),
            );
          } else if (!isEmptyDoc(body)) {
            mineRef.current = body;
            const row = await createRow('docs', { body, ...place });
            idRef.current = row.id;
            if (liveRef.current) {
              setDocId(row.id);
              setEditedAt(row.updated_at);
              onCreatedRef.current?.(row.id);
            }
            settleDraft(
              rowDraftDeps('docs', row.id),
              `doc:${row.id}`,
              () => readDocDraft(row.id)?.body === body,
              () => clearDocDraft(row.id),
            );
          }
        },
        SAVE_DELAY,
        (error) => {
          if (isForgotten()) return;
          const kind = failKind(error);
          const text = bodyRef.current;
          toastSaveFailure(
            kind,
            kind === 'permanent' ? () => void copyToClipboard(text) : undefined,
          );
        },
        initialId ? initialBody : undefined,
      ),
    [initialId],
  );

  const change = useCallback(
    (body: string) => {
      if (!isOpen()) return;
      bodyRef.current = body;
      if (idRef.current) writeDocDraft(idRef.current, body, baseRef.current);
      saver.set(body);
    },
    [saver],
  );

  // restored draft from a killed app, or a non-empty new doc started from capture, queues right away
  useEffect(() => {
    if (start.restored || (!initialId && !isEmptyDoc(start.body))) saver.set(start.body);
  }, [saver]);

  useEffect(() => onAppState((active) => active || void saver.flush()), [saver]);
  useEffect(() => onFlush(saver.flush), [saver]);

  useEffect(() => {
    liveRef.current = true;
    return () => {
      liveRef.current = false;
      void saver.flush().then(() => saver.dispose());
    };
  }, [saver]);

  const rebase = useCallback((next: Base | null) => {
    baseRef.current = next;
  }, []);

  const known = useCallback(
    (body: string) => {
      bodyRef.current = body;
      saver.known(body);
    },
    [saver],
  );

  return {
    start: start.body,
    docId,
    editedAt,
    setEditedAt,
    change,
    flush: saver.flush,
    rebase,
    known,
    busy: saver.busy,
    base: () => baseRef.current,
    mine: () => mineRef.current,
  };
}
