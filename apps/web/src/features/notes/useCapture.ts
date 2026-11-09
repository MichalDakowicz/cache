import { useCallback, useRef, useState } from 'react';
import { createNote, setPinned } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import { toast } from '../../lib/toast';
import { joinNote } from './noteText';
import { useBodyEditor, type BodyEditor } from './useBodyEditor';

export interface Capture {
  open: boolean;
  title: string;
  body: string;
  pinned: boolean;
  titleRef: React.RefObject<HTMLInputElement>;
  editor: BodyEditor;
  setTitle: (value: string) => void;
  openBar: () => void;
  togglePin: () => void;
  addTag: () => void;
  addReminder: () => void;
  makeChecklist: () => void;
  /** Saves what was typed (if anything) and collapses; `announce` shows the toast. */
  finish: (announce: boolean) => void;
}

/** The capture bar: opens on focus or N, saves on Escape, Done or a click elsewhere. */
export function useCapture(onSaved: () => void): Capture {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinnedDraft] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const editor = useBodyEditor('', setBody);
  const { reset, checklist, focus: focusBody, addTag: tagBody, remind } = editor;

  const openBar = useCallback(() => {
    setOpen(true);
    titleRef.current?.focus();
  }, []);

  const save = useCallback(
    async (text: string, pin: boolean, announce: boolean) => {
      try {
        const note = await createNote({ body: text });
        if (pin) await setPinned(note.id, true);
        if (announce) toast('Note saved');
        onSaved();
      } catch {
        toast('Could not reach the server');
      }
    },
    [onSaved],
  );

  const finish = useCallback(
    (announce: boolean) => {
      const text = joinNote(title, body);
      setOpen(false);
      if (!text.trim()) return;
      setTitle('');
      setBody('');
      reset('');
      setPinnedDraft(false);
      void save(text, pinned, announce);
    },
    [title, body, pinned, save, reset],
  );

  const makeChecklist = useCallback(() => {
    setOpen(true);
    checklist();
    requestAnimationFrame(() => focusBody());
  }, [checklist, focusBody]);

  useAppEvent('new-note', openBar);
  useAppEvent('checklist', makeChecklist);
  useAppEvent('escape', () => {
    if (open) {
      finish(true);
      (document.activeElement as HTMLElement | null)?.blur();
    }
  });
  useAppEvent('paste-note', () => {
    void navigator.clipboard
      .readText()
      .then((text) => (text.trim() ? save(text, false, true) : undefined))
      .catch(() => toast('Allow clipboard access to paste'));
  });

  return {
    open,
    title,
    body,
    pinned,
    titleRef,
    editor,
    setTitle,
    openBar,
    togglePin: () => setPinnedDraft((p) => !p),
    addTag: tagBody,
    addReminder: remind,
    makeChecklist,
    finish,
  };
}
