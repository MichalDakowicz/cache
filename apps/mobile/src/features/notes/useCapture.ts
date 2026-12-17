import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import {
  joinNote,
  randomUuid,
  restoreDraft,
  removeImage,
  resumeCapture,
  settleKeptDraft as settleDraft,
  type CaptureDraft as Draft,
} from '@cache/core';
import { captureIdOf, draftToKeep, finishesOnFlush } from '../../lib/captureStage';
import { docIdOfToken } from '../../lib/draftKeys';
import { createFinished } from '../../lib/finishedCaptures';
import { createPendingSaves } from '../../lib/pendingSaves';
import { onAppState } from '../../native/appState';
import type { ImageOps } from '../images/types';
import { useImageOps } from '../images/useImageOps';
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
import { composeText } from './noteFrame';
import { newDoc, setCapturing } from './noteNav';
import { failKind, toastSaveFailure } from './saveToast';
import { useCaptureImages, type Claimed } from './useCaptureImages';
import { useRowsEditor, type RowsEditor } from './useRowsEditor';

export interface Capture {
  open: boolean;
  title: string;
  pinned: boolean;
  /** The title field takes the caret on opening, unless it opened by the checklist button or from a draft. */
  focusTitle: boolean;
  editor: RowsEditor;
  /** Adding a picture: the gallery or camera, or one pasted by the keyboard. */
  images: Pick<ReturnType<typeof useCaptureImages>, 'choose' | 'paste'> & {
    ops: ImageOps;
    /** The viewer and the ⋯ sheet of its pictures; drawn once, wherever the bar is. */
    layer: ReactElement;
  };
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
  // the note's id is chosen now (or kept from the draft), so the pictures' files and the note agree
  const noteId = useRef(captureIdOf(stored, randomUuid()));

  const setOpen = useCallback((value: boolean) => {
    setOpenState(value);
    setCapturing(value);
  }, []);

  useEffect(() => {
    if (kept && !blank(kept)) setCapturing(true);
  }, [kept]);

  const openBar = useCallback(() => {
    if (!isOpen()) return;
    setByList(false);
    setOpen(true);
  }, [setOpen]);
  const latest = useRef<Draft>({ title, body, pinned });
  latest.current = { title, body, pinned };
  // the doc a "Start a doc" killed before it cleared the bar handed this text to
  const docToken = useRef(kept?.docToken);
  const exists = (id: string) => readRow('notes', id).then((row) => row !== null);
  const [finished] = useState(() => createFinished(exists));

  const pics = useCaptureImages({
    editor,
    openBar,
    noteId: () => noteId.current,
    keep: () => {
      const { title: t, pinned: p } = latest.current;
      const draft = draftToKeep(t, editor.read(), p, noteId.current, docToken.current);
      if (draft) writeCaptureDraft(draft);
    },
    saved: finished.saved,
  });
  // the bar's own pictures: the same viewer and ⋯ sheet, on the text typed so far
  const { ops, layer, retire } = useImageOps({
    kind: 'note',
    read: editor.read,
    write: async (change) => editor.write(change(editor.read())),
    saveOff: true,
  });

  // what is typed is kept (encrypted) until it is saved, in case the app is killed meanwhile
  useEffect(() => {
    if (!open || !isOpen()) return;
    // the picture lines stay: their files are kept too, so a restart brings the pictures back
    const draft = draftToKeep(title, body, pinned, noteId.current, docToken.current);
    if (draft) writeCaptureDraft(draft);
    else clearCaptureDraft();
  }, [open, title, body, pinned]);

  // pictures of a draft that outlived the app: shown again, or handed over when their note exists
  const { revive } = pics;
  useEffect(() => {
    // a note that cannot be looked up now keeps its pictures for the next start
    void revive(stored?.body ?? '', exists)
      .then((lost) => {
        if (!lost.length) return;
        const next = lost.reduce(removeImage, latest.current.body);
        setBody(next);
        reset(next);
      })
      .catch(() => undefined);
  }, []);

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
    const savedId = stored.noteId;
    const text = { title: stored.title, body: stored.body, pinned: stored.pinned };
    let live = true;
    void readRow('notes', savedId)
      .then(
        (row) => row !== null,
        () => false,
      )
      .then((exists) => {
        if (!live) return;
        // a retry lands on the same row; a note that did land leaves the bar a new id
        if (resumeCapture(stored, exists) === 'restore') return putBack(text);
        if (noteId.current === savedId) noteId.current = randomUuid();
        // typing since has already replaced the stored draft: that one stays
        if (readCaptureDraft()?.noteId === savedId) clearCaptureDraft();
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
      place: { workspace_id?: string },
      id: string,
      claimed: Claimed,
    ) => {
      // the id is kept with the draft first: a kill after the note was queued must not save it twice
      writeCaptureDraft({ ...lost, noteId: id });
      const create = (async () => {
        // the pictures name this note first: a kill after the create hands them over to it
        const named = { ids: claimed.ids, files: await pics.adopt(claimed, id) };
        await createRow('notes', { body: text, ...(pin ? { pinned: true } : {}), ...place }, id);
        return named;
      })();
      finished.track(id, create);
      let named: Claimed;
      try {
        named = await create;
      } catch (e) {
        // a wipe drops the text on purpose; anything else puts it back instead of losing it
        if (isForgotten()) return;
        pics.restore(claimed);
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
          return d !== null && joinNote(d.title, d.body) === joinNote(lost.title, lost.body);
        },
        clearCaptureDraft,
      );
      if (announce) toast('Note saved');
      // only now that the note is queued can its pictures name it as their parent
      await pics.store(id, named);
    },
    [putBack, finished, pics.restore, pics.store, pics.adopt],
  );

  const finish = useCallback(
    (announce: boolean) => {
      if (!isOpen()) return;
      const text = composeText(title, body);
      setOpen(false);
      // an Undo still offered for this capture's pictures would land in the next one
      retire();
      if (!text.trim()) {
        pics.discardAll();
        return clearCaptureDraft();
      }
      setTitleState('');
      setBody('');
      reset('');
      setPinned(false);
      // the workspace is read now, at submit, not when the write gets going
      const id = noteId.current;
      noteId.current = randomUuid();
      const claimed = pics.claim(text);
      const lost = { title, body, pinned };
      const run = save(text, pinned, announce, lost, newItemPlace(), id, claimed);
      void saving.add(run.finally(() => finished.over(id)));
      // saved as a note instead: the doc an interrupted "Start a doc" stored must not appear too
      if (docToken.current) clearNewDocDraft(docToken.current);
      docToken.current = undefined;
    },
    [title, body, pinned, save, reset, setOpen, retire, finished, pics.claim, pics.discardAll],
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
    // as in finish: the Undo toasts end, and the pictures leave with their text
    retire();
    const claimed = pics.claim(handed.body);
    if (handed.token) pics.toDoc(claimed, docIdOfToken(handed.token));
    noteId.current = randomUuid();
    setOpen(false);
    setTitleState('');
    setBody('');
    reset('');
    setPinned(false);
    newDoc(handed.body, null, handed.token);
  }, [title, body, pinned, reset, setOpen, retire, pics.claim, pics.toDoc]);

  // going to the background may be the last the app does: what is in the bar becomes a note in the
  // queue now, and the push that follows waits for that save
  const finishNow = useRef(finish);
  finishNow.current = finish;
  useEffect(
    () =>
      onFlush(async (picking) => {
        // in the gallery or camera the owner is still writing: nothing is saved yet
        if (isOpen() && finishesOnFlush(blank(latest.current), picking)) {
          finishNow.current(false);
        }
        await saving.settled();
      }),
    [],
  );

  // a picture the camera handed back to an activity Android had killed
  const { takePending } = pics;
  useEffect(() => {
    takePending();
    return onAppState((active) => active && takePending());
  }, []);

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
    images: { choose: pics.choose, paste: pics.paste, ops, layer },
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
