import { useCallback, useEffect, useRef, useState } from 'react';
import { joinNote } from '@cache/core';
import { restoreDraft, type Draft } from '../../lib/captureDraft';
import { settleDraft } from '../../lib/draftKeeper';
import { toast } from '../../ui/Toast';
import { noteTouch } from '../lock/activity';
import { isOpen } from '../lock/lockStore';
import { rowDraftDeps } from '../sync/draftDeps';
import { clearCaptureDraft, readCaptureDraft, writeCaptureDraft } from '../sync/drafts';
import { isForgotten } from '../sync/syncInstance';
import { createRow } from '../sync/writes';
import { setCapturing } from './noteNav';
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
}

const blank = (d: Draft) => !joinNote(d.title, d.body).trim();

/** The capture bar: opens on a tap, saves on Done, Back or a tap elsewhere; empty saves nothing. */
export function useCapture(): Capture {
  // text left in the bar when the app was killed comes back, open, without taking the keyboard
  const [kept] = useState(readCaptureDraft);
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

  // what is typed is kept (encrypted) until it is saved, in case the app is killed meanwhile
  useEffect(() => {
    if (!open || !isOpen()) return;
    const draft = { title, body, pinned };
    if (blank(draft)) clearCaptureDraft();
    else writeCaptureDraft(draft);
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

  const save = useCallback(
    async (text: string, pin: boolean, announce: boolean, lost: Draft) => {
      let id: string;
      try {
        id = (await createRow('notes', { body: text, ...(pin ? { pinned: true } : {}) })).id;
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
      void save(text, pinned, announce, { title, body, pinned });
    },
    [title, body, pinned, save, reset, setOpen],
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
    openBar: () => {
      if (!isOpen()) return;
      setByList(false);
      setOpen(true);
    },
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
  };
}
