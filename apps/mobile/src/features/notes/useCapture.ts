import { useCallback, useRef, useState } from 'react';
import { joinNote } from '@cache/core';
import { restoreDraft, type Draft } from '../../lib/captureDraft';
import { toast } from '../../ui/Toast';
import { noteTouch } from '../lock/activity';
import { createRow } from '../sync/writes';
import { setCapturing } from './noteNav';
import { failKind, toastSaveFailure } from './saveToast';
import { useRowsEditor, type RowsEditor } from './useRowsEditor';

export interface Capture {
  open: boolean;
  title: string;
  pinned: boolean;
  /** The title field takes the caret on opening, unless it opened by the checklist button. */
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

/** The capture bar: opens on a tap, saves on Done, Back or a tap elsewhere; empty saves nothing. */
export function useCapture(): Capture {
  const [open, setOpenState] = useState(false);
  const [title, setTitleState] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);
  const [byList, setByList] = useState(false);
  const editor = useRowsEditor('', setBody);
  const { reset, checklist } = editor;

  const setOpen = useCallback((value: boolean) => {
    setOpenState(value);
    setCapturing(value);
  }, []);

  const latest = useRef<Draft>({ title, body, pinned });
  latest.current = { title, body, pinned };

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
      try {
        await createRow('notes', { body: text, ...(pin ? { pinned: true } : {}) });
      } catch (e) {
        // nothing was created, so the text goes back into the bar instead of being lost
        putBack(lost);
        toastSaveFailure(failKind(e));
        return;
      }
      if (announce) toast('Note saved');
    },
    [putBack],
  );

  const finish = useCallback(
    (announce: boolean) => {
      const text = joinNote(title, body);
      setOpen(false);
      if (!text.trim()) return;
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
      setTitleState(value);
      noteTouch();
    },
    openBar: () => {
      setByList(false);
      setOpen(true);
    },
    togglePin: () => setPinned((p) => !p),
    makeChecklist: () => {
      setByList(true);
      setOpen(true);
      checklist();
    },
    finish,
  };
}
