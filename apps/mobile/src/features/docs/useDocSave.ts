import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isEmptyDoc, settleKeptDraft as settleDraft, type Base, type Doc } from '@cache/core';
import { createDocSaver } from '../../lib/docSaveSteps';
import { docBaseOf } from '../../lib/docRows';
import { draftStart } from '../../lib/draftStart';
import { onAppState } from '../../native/appState';
import { copyToClipboard } from '../../native/clipboard';
import { isOpen } from '../lock/lockStore';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { rowDraftDeps } from '../sync/draftDeps';
import {
  clearDocDraft, clearNewDocDraft, readDocDraft, readNewDocDraft,
  writeDocDraft, writeNewDocDraft,
} from '../sync/drafts';
import { onFlush } from '../sync/flushRegistry';
import { isForgotten } from '../sync/syncInstance';
import { createRow, readRow, updateRow } from '../sync/writes';
import { newItemPlace } from '../workspaces/newItemPlace';

export interface UseDocSaveOptions {
  /** Stable for the life of the route: the new route's key or an existing doc's id. */
  routeKey: string | number;
  id: string | null;
  initialBody: string;
  base: Base | null;
  /** The current stored row, once available. */
  doc: Doc | null;
  initialEditedAt?: string;
  onCreated?: (id: string) => void;
}

function startOf(id: string | null, initialBody: string, base: Base | null) {
  if (!id) {
    const draft = readNewDocDraft();
    return { body: draft?.body ?? initialBody, base: null, restored: !!draft };
  }
  const draft = readDocDraft(id);
  const stored = { body: initialBody, base };
  const start = draftStart(draft, stored);
  if (start.kind === 'restore') return { body: start.body, base: start.base, restored: true };
  if (draft) clearDocDraft(id);
  return { ...stored, restored: false };
}

/** Autosaves one open doc, retaining encrypted drafts through creation and pending writes. */
export function useDocSave({
  routeKey, id: initialId, initialBody, base: initialBase, doc,
  initialEditedAt = '', onCreated,
}: UseDocSaveOptions) {
  const [start] = useState(() => startOf(initialId, initialBody, initialBase));
  const [docId, setDocId] = useState<string | null>(initialId);
  const [editedAt, setEditedAt] = useState(initialEditedAt);
  const [settled, setSettled] = useState(0);
  const [place] = useState(() => (initialId ? {} : newItemPlace()));
  const live = useRef(true);
  const onCreatedRef = useRef(onCreated);
  onCreatedRef.current = onCreated;

  const saver = useMemo(() => createDocSaver(initialId, start.body, start.base, {
    create: async (body) => {
      const row = await createRow('docs', { body, ...place });
      if (live.current) setEditedAt(row.updated_at);
      return row.id;
    },
    update: async (id, body, base) => {
      await updateRow('docs', id, { body }, base);
      const row = await readRow('docs', id);
      if (row && live.current) setEditedAt(row.updated_at);
    },
    writeDraft: (id, body, base) => {
      if (id) writeDocDraft(id, body, base);
      else writeNewDocDraft(body);
    },
    migrateDraft: (id, body, base) => {
      writeDocDraft(id, body, base);
      if (readNewDocDraft()?.body === body) clearNewDocDraft();
    },
    settle: (id, body) => settleDraft(
      rowDraftDeps('docs', id), `doc:${id}`,
      () => readDocDraft(id)?.body === body, () => clearDocDraft(id),
    ),
    created: (id) => {
      if (live.current) { setDocId(id); onCreatedRef.current?.(id); }
    },
    idle: () => { if (live.current) setSettled((n) => n + 1); },
    error: (error) => {
      if (isForgotten()) return;
      const kind = failKind(error);
      toastSaveFailure(kind, kind === 'permanent' ? () => void copyToClipboard(saver.body()) : undefined);
    },
  }, initialBody), [routeKey]);

  const change = useCallback((body: string) => {
    if (isOpen()) saver.change(body);
  }, [saver]);

  useEffect(() => {
    if (start.restored || (!initialId && !isEmptyDoc(start.body))) saver.change(start.body);
  }, [saver]);
  useEffect(() => {
    if (doc && doc.id === docId) saver.rebaseStored(doc.body, docBaseOf(doc));
  }, [doc, docId, saver, settled]);
  useEffect(() => onAppState((active) => active || void saver.flush()), [saver]);
  useEffect(() => onFlush(saver.flush), [saver]);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; void saver.flush().then(() => saver.dispose()); };
  }, [saver]);

  return { start: start.body, docId, editedAt, setEditedAt, change, flush: saver.flush,
    rebase: saver.rebase, known: saver.known, busy: saver.busy, base: saver.base, mine: saver.mine };
}
export type DocSave = ReturnType<typeof useDocSave>;
