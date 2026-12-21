import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  editedLabel,
  extractTags,
  joinImages,
  splitImages,
  topLine,
  type Doc,
} from '@cache/core';
import { docBaseOf } from '../../lib/docRows';
import { opensWriting, type DocRoute } from '../../lib/docRoute';
import { judgeStored } from '../../lib/storedText';
import { footLabel } from '../../lib/syncText';
import { merging } from '../conflict/conflictEngine';
import { registerEditor } from '../conflict/editorRegistry';
import { useSplit } from '../conflict/useSplit';
import type { ImageHost } from '../images/useImageOps';
import { editBody } from '../notes/editBody';
import { closeDoc, menus, setDocBridge } from '../notes/noteNav';
import { useTouchHeld } from '../notes/touch';
import { useDocEditor } from './useDocEditor';
import { useDocs } from './useDocs';
import { useDocSave } from './useDocSave';

/** A body as the editor writes it back: header image lines first, attachments last. */
const asWritten = (body: string): string => joinImages(splitImages(body));

/**
 * One open doc: its autosave, its editor and the ways the rest of the app reaches into it (the
 * ⋯ menu's Copy text, a conflict choice, a Discard). What another device wrote replaces the text
 * only when nothing typed here waits and no finger is on the screen; otherwise `elsewhere` says so.
 * A copy of one of its own saves coming back is never taken for another device's.
 */
export function useDocSession(
  route: DocRoute,
  doc: Doc | null,
  onBound: (key: number, id: string) => void,
) {
  const [born] = useState(() => new Date().toISOString());
  const save = useDocSave({
    routeKey: route.routeKey,
    id: route.id,
    initialBody: doc?.body ?? route.initialBody,
    base: doc ? docBaseOf(doc) : null,
    doc,
    initialEditedAt: doc?.updatedAt ?? '',
    onCreated: (id) => typeof route.routeKey === 'number' && onBound(route.routeKey, id),
    handoff: route.handoff,
  });
  const editor = useDocEditor(save.start, save.change);
  const id = save.docId;
  const { refused } = useDocs();
  const touching = useTouchHeld();
  const [elsewhere, setElsewhere] = useState(false);
  const seen = useRef(doc?.body ?? '');
  const split = useSplit({ id: id ?? '', body: doc?.body ?? '' }, 'docs');

  // a conflict takes the screen: the ⋯ sheet must not stay actionable over the split view
  const conflicted = split !== null;
  useEffect(() => {
    if (!conflicted || !id) return;
    const m = menus.get();
    if (m.docSheet === id) menus.set({ docSheet: null });
    if (m.docImage === id) menus.set({ docImage: null });
  }, [conflicted, id]);

  // a new doc opens writing: the caret on its first line and the keyboard up
  useEffect(() => {
    if (opensWriting(route)) editor.activate(0);
  }, []);

  // the text the drafts resolved to once the route was claimed (a restored draft)
  useEffect(() => {
    if (!save.busy() && editor.read() !== asWritten(save.start)) editor.reset(save.start);
  }, [save.start]);

  useEffect(() => {
    if (!doc || touching || merging.get().has(`docs:${doc.id}`)) return;
    const move = judgeStored({
      same: asWritten(doc.body) === editor.read(),
      changed: doc.body !== seen.current,
      ours: save.sent(doc.body),
      busy: save.busy(),
    });
    seen.current = doc.body;
    if (move === 'same') {
      if (!save.busy()) {
        save.rebase(docBaseOf(doc));
        save.settleSent(doc.body);
      }
      setElsewhere(false);
    } else if (move === 'elsewhere') setElsewhere(true);
    else if (move === 'take') {
      save.rebase(docBaseOf(doc));
      save.known(doc.body);
      save.settleSent(doc.body);
      editor.reset(doc.body);
      setElsewhere(false);
    }
  }, [doc?.body, doc?.updatedAt, touching, save.settled]);

  useEffect(() => {
    if (!id) return;
    setDocBridge({ id, read: editor.read, flush: save.flush, apply: editor.write });
    const off = registerEditor('docs', id, {
      read: editor.read,
      replace: editor.reset,
      rebase: (version) => save.rebase(version),
      flush: save.flush,
      close: closeDoc,
    });
    return () => {
      setDocBridge(null);
      off();
    };
  }, [id, editor, save.flush, save.rebase]);

  const body = editor.read();
  const editedAt = doc?.updatedAt || save.editedAt || born;
  const isRefused = id !== null && refused.has(id);
  const meta = useMemo(
    () => topLine(extractTags(body), editedAt, body, undefined, isRefused, elsewhere),
    [body, editedAt, isRefused, elsewhere],
  );
  const foot = footLabel({ refused: isRefused, elsewhere, edited: editedLabel(editedAt) });
  const flush = useCallback(() => save.flush(), [save]);
  const images: ImageHost = {
    kind: 'doc',
    read: editor.read,
    write: async (change) =>
      id ? editBody(id, change, 'docs') : editor.write(change(editor.read())),
  };
  return { editor, id, split, meta, foot, body, flush, images };
}
