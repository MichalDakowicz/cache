import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { settleKeptDraft as settleDraft, type Base, type Doc } from '@cache/core';
import { createDocSaver, type DocDraftStore } from '../../lib/docSaveSteps';
import { docBaseOf, docFromRow } from '../../lib/docRows';
import { onAppState } from '../../native/appState';
import { copyToClipboard } from '../../native/clipboard';
import { isOpen } from '../lock/lockStore';
import { holdClosing } from '../notes/editBody';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { rowDraftDeps } from '../sync/draftDeps';
import {
  clearDocDraft,
  clearNewDocDraft,
  newDocDraftTokens,
  readDocDraft,
  readNewDocDraft,
  writeDocDraft,
  writeNewDocDraft,
} from '../sync/drafts';
import { docMade } from './docPictures';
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
  /** A new route's `token` (`OpenDoc`): the draft the capture bar stored for it. */
  handoff?: string | undefined;
}

const DRAFTS: DocDraftStore = {
  readDoc: readDocDraft,
  writeDoc: writeDocDraft,
  clearDoc: clearDocDraft,
  newTokens: newDocDraftTokens,
  readNew: readNewDocDraft,
  writeNew: writeNewDocDraft,
  clearNew: clearNewDocDraft,
};
/** The new-doc drafts an open doc screen in this process owns, so no other screen takes them. */
const LIVE_NEW_DOCS = new Set<string>();

/** Autosaves one open doc, retaining encrypted drafts through creation and pending writes. */
export function useDocSave({
  routeKey,
  id: initialId,
  initialBody,
  base: initialBase,
  doc,
  initialEditedAt = '',
  onCreated,
  handoff,
}: UseDocSaveOptions) {
  const [docId, setDocId] = useState<string | null>(initialId);
  const [editedAt, setEditedAt] = useState(initialEditedAt);
  const [settled, setSettled] = useState(0);
  const [place] = useState(() => (initialId ? {} : newItemPlace()));
  const idNow = useRef(docId);
  idNow.current = docId;
  const live = useRef(true);
  const onCreatedRef = useRef(onCreated);
  onCreatedRef.current = onCreated;

  const saver = useMemo(
    () =>
      createDocSaver(
        initialId,
        initialBody,
        initialBase,
        {
          drafts: DRAFTS,
          live: LIVE_NEW_DOCS,
          create: async (body, id) => {
            const row = await createRow('docs', { body, ...place }, id);
            if (live.current) setEditedAt(row.updated_at);
          },
          stored: async (id) => {
            const row = await readRow('docs', id);
            return row ? docFromRow(row).body : null;
          },
          update: async (id, body, base) => {
            await updateRow('docs', id, { body }, base);
            const row = await readRow('docs', id);
            if (row && live.current) setEditedAt(row.updated_at);
          },
          settle: (id, body) =>
            settleDraft(
              rowDraftDeps('docs', id),
              `doc:${id}`,
              () => readDocDraft(id)?.body === body,
              () => clearDocDraft(id),
            ),
          created: (id) => {
            docMade(id);
            if (live.current) {
              setDocId(id);
              onCreatedRef.current?.(id);
            }
          },
          idle: () => {
            if (live.current) setSettled((n) => n + 1);
          },
          retire: (id, done) =>
            settleDraft(rowDraftDeps('docs', id), `new-doc:${id}`, () => true, done),
          error: (error) => {
            if (isForgotten()) return;
            const kind = failKind(error);
            toastSaveFailure(
              kind,
              kind === 'permanent' ? () => void copyToClipboard(saver.body()) : undefined,
            );
          },
        },
        handoff ?? null,
      ),
    [routeKey],
  );
  // the drafts are taken over once the screen is really mounted, never by a render that may be dropped
  const [start, setStart] = useState(saver.start);

  const change = useCallback(
    (body: string) => {
      if (isOpen()) saver.change(body);
    },
    [saver],
  );

  useLayoutEffect(() => {
    live.current = true;
    setStart(saver.claim());
    return () => {
      live.current = false;
      const done = saver.leave();
      // an Undo of a removed picture after the doc closed edits the text as this save left it
      if (idNow.current) holdClosing(idNow.current, done);
    };
  }, [saver]);
  useEffect(() => {
    void saver.open();
  }, [saver]);
  useEffect(() => {
    if (doc && doc.id === docId) saver.rebaseStored(doc.body, docBaseOf(doc));
  }, [doc, docId, saver, settled]);
  useEffect(() => onAppState((active) => active || void saver.flush()), [saver]);
  useEffect(() => onFlush(saver.flush), [saver]);

  return {
    start,
    docId,
    editedAt,
    setEditedAt,
    change,
    flush: saver.flush,
    rebase: saver.rebase,
    known: saver.known,
    busy: saver.busy,
    base: saver.base,
    mine: saver.mine,
    sent: saver.sent,
    settleSent: saver.settleSent,
    /** Counts the times the saver went idle. */
    settled,
  };
}
export type DocSave = ReturnType<typeof useDocSave>;
