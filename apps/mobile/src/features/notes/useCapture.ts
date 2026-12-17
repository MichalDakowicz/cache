import { useCallback, useEffect, useRef, useState } from 'react';
import {
  joinNote,
  randomUuid,
  restoreDraft,
  resumeCapture,
  settleKeptDraft as settleDraft,
  type CaptureDraft as Draft,
} from '@cache/core';
import { createPendingSaves } from '../../lib/pendingSaves';
import { toast } from '../../ui/Toast';
import { noteTouch } from '../lock/activity';
import { isOpen } from '../lock/lockStore';
import { onFlush } from '../sync/flushRegistry';
import { rowDraftDeps } from '../sync/draftDeps';
import {
  clearCaptureDraft,
  clearNewDocDraft,
  readCaptureDraft,
  writeCaptureDraft,
} from '../sync/drafts';
import { isForgotten } from '../sync/syncInstance';
import { newItemPlace } from '../workspaces/newItemPlace';
import { createRow, readRow } from '../sync/writes';
import { handCaptureToDoc } from './captureHandoff';
import { newDoc, setCapturing } from './noteNav';
import { failKind, toastSaveFailure } from './saveToast';
import { useRowsEditor, type RowsEditor } from './useRowsEditor';

export interface Capture {
  open: boolean;
  title: string;
  pinned: boolean;
  /** The title field takes the caret on opening, unless it opened by the checklist button or from a draft. */
  focusTitle: boolean;
  editor: RowsEditor;
  setTitle: (value: string) => void;
  openBar: () => void;
  togglePin: () => void;
  /** Opens with a first checklist item, or turns what is written into one. */
  makeChecklist: () => void;
  /** Saves what was typed (if anything) and closes; `announce` shows the toast. */
  finish: (announce: boolean) => void;
  /** Makes what was typed the start of a new doc and clears the bar; no note is saved. */
  startDoc: () => void;
}

/** Saves of captured text still on their way: leaving the app waits for them before it pushes. */
const saving = createPendingSaves();

const blank = (d: Draft) => !joinNote(d.title, d.body).trim();

/** The capture bar: opens on a tap, saves on Done, Back or a tap elsewhere; empty saves nothing. */
export function useCapture(): Capture {
  // text left in the bar when the app was killed comes back, open, without taking the keyboard
  const [stored] = useState(readCaptureDraft);
  // one that already has a note id may have been saved before the kill: it waits for that check
  const [kept] = useState(() => (stored?.noteId === undefined ? stored : null));
  const [open, setOpenState] = useState(kept !== null && !blank(kept));
  const [title, setTitleState] = useState(kept?.title ?? '');
  const [body, setBody] = useState(kept?.body ?? '');
  const [pinned, setPinned] = useState(kept?.pinned ?? false);
  const [byList, setByList] = useState(kept !== null);
  const editor = useRowsEditor(kept?.body ?? '', setBody);
  const { reset, checklist } = editor;

  const setOpen = useCallback((value: boolean) => {
    setOpenState(value);
    setCapturing(value);
  }, []);

  useEffect(() => {
    if (kept && !blank(kept)) setCapturing(true);
  }, [kept]);

  const latest = useRef<Draft>({ title, body, pinned });
  latest.current = { title, body, pinned };
  // the doc a "Start a doc" killed before it cleared the bar handed this text to
  const docToken = useRef(kept?.docToken);

  // what is typed is kept (encrypted) until it is saved, in case the app is killed meanwhile
  useEffect(() => {
    if (!open || !isOpen()) return;
    const draft = { title, body, pinned };
    if (blank(draft)) clearCaptureDraft();
    else writeCaptureDraft(docToken.current ? { ...draft, docToken: docToken.current } : draft);
  }, [open, title, body, pinned]);

  const putBack = useCallback(
    (lost: Draft) => {
      const next = restoreDraft(latest.current, lost);
      setTitleState(next.title);
      setBody(next.body);
      reset(next.body);
      setPinned(next.pinned);
      setOpen(true);
    },
    [reset, setOpen],
  );

  // a draft saved under a note id: if that note is in the copy the text is already a note
  useEffect(() => {
    if (!stored || stored.noteId === undefined) return;
    const { noteId } = stored;
    const text = { title: stored.title, body: stored.body, pinned: stored.pinned };
    let live = true;
    void readRow('notes', noteId)
      .then(
        (row) => row !== null,
        () => false,
      )
      .then((exists) => {
        if (!live) return;
        if (resumeCapture(stored, exists) === 'restore') return putBack(text);
        // typing since has already replaced the stored draft: that one stays
        if (readCaptureDraft()?.noteId === noteId) clearCaptureDraft();
      });
    return () => {
      live = false;
    };
  }, [stored, putBack]);

  const save = useCallback(
    async (
      text: string,
      pin: boolean,
      announce: boolean,
      lost: Draft,
      place: { workspace_id?: string; folder_id?: string },
    ) => {
      // the id is kept with the draft first: a kill after the note was queued must not save it twice
      const id = randomUuid();
      writeCaptureDraft({ ...lost, noteId: id });
      try {
        await createRow('notes', { body: text, ...(pin ? { pinned: true } : {}), ...place }, id);
      } catch (e) {
        // a wipe drops the text on purpose; anything else puts it back instead of losing it
        if (isForgotten()) return;
        putBack(lost);
        toastSaveFailure(failKind(e));
        return;
      }
      // the draft goes once the note has left this phone's queue (at once when that survives a kill)
      settleDraft(
        rowDraftDeps('notes', id),
        'capture',
        () => {
          const d = readCaptureDraft();
          return d !== null && joinNote(d.title, d.body) === text;
        },
        clearCaptureDraft,
      );
      if (announce) toast('Note saved');
    },
    [putBack],
  );

  const finish = useCallback(
    (announce: boolean) => {
      if (!isOpen()) return;
      const text = joinNote(title, body);
      setOpen(false);
      if (!text.trim()) return clearCaptureDraft();
      setTitleState('');
      setBody('');
      reset('');
      setPinned(false);
      // the workspace is read now, at submit, not when the write gets going
      void saving.add(save(text, pinned, announce, { title, body, pinned }, newItemPlace()));
      // saved as a note instead: the doc an interrupted "Start a doc" stored must not appear too
      if (docToken.current) clearNewDocDraft(docToken.current);
      docToken.current = undefined;
    },
    [title, body, pinned, save, reset, setOpen],
  );

  const startDoc = useCallback(() => {
    if (!isOpen()) return;
    // the bar keeps its text (and its draft) unless the doc's draft is stored first
    const handed = handCaptureToDoc({
      title,
      body,
      pinned,
      ...(docToken.current ? { docToken: docToken.current } : {}),
    });
    if (!handed) return toastSaveFailure('local');
    docToken.current = undefined;
    setOpen(false);
    setTitleState('');
    setBody('');
    reset('');
    setPinned(false);
    newDoc(handed.body, null, handed.token);
  }, [title, body, pinned, reset, setOpen]);

  const openBar = useCallback(() => {
    if (!isOpen()) return;
    setByList(false);
    setOpen(true);
  }, [setOpen]);

  // going to the background may be the last the app does: what is in the bar becomes a note in the
  // queue now, and the push that follows waits for that save
  const finishNow = useRef(finish);
  finishNow.current = finish;
  useEffect(
    () =>
      onFlush(async () => {
        if (isOpen() && !blank(latest.current)) finishNow.current(false);
        await saving.settled();
      }),
    [],
  );

  return {
    open,
    title,
    pinned,
    focusTitle: !byList,
    editor,
    setTitle: (value) => {
      if (!isOpen()) return;
      setTitleState(value);
      noteTouch();
    },
    openBar,
    togglePin: () => {
      if (isOpen()) setPinned((p) => !p);
    },
    makeChecklist: () => {
      if (!isOpen()) return;
      setByList(true);
      setOpen(true);
      checklist();
    },
    finish,
    startDoc,
  };
}
