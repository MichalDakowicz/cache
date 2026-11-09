import { useCallback, useRef, useState } from 'react';
import { createNote, setPinned } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import { toast } from '../../lib/toast';
import { joinNote, toChecklist } from './noteText';

export interface Capture {
  open: boolean;
  title: string;
  body: string;
  pinned: boolean;
  titleRef: React.RefObject<HTMLInputElement>;
  bodyRef: React.RefObject<HTMLTextAreaElement>;
  setTitle: (value: string) => void;
  setBody: (value: string) => void;
  openBar: () => void;
  togglePin: () => void;
  addTag: () => void;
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
  const bodyRef = useRef<HTMLTextAreaElement>(null);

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
      setPinnedDraft(false);
      void save(text, pinned, announce);
    },
    [title, body, pinned, save],
  );

  const makeChecklist = useCallback(() => {
    setOpen(true);
    setBody((current) => toChecklist(current));
    requestAnimationFrame(() => bodyRef.current?.focus());
  }, []);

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
    bodyRef,
    setTitle,
    setBody,
    openBar,
    togglePin: () => setPinnedDraft((p) => !p),
    addTag: () => {
      setBody((b) => `${b}${b && !/\s$/.test(b) ? ' ' : ''}#`);
      bodyRef.current?.focus();
    },
    makeChecklist,
    finish,
  };
}
