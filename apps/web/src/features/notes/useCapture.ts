import { useCallback, useRef, useState } from 'react';
import { useAppEvent } from '../../lib/appEvents';
import { useCaptureImages } from './useCaptureImages';
import { useNoteImages } from './useNoteImages';
import { toast } from '../../lib/toast';
import { newItemPlace } from '../workspaces/newItemPlace';
import {
  joinImages,
  restoreDraft,
  serializeImageToken,
  splitImages,
  type CaptureDraft as Draft,
} from '@cache/core';
import { failKind, toastSaveFailure } from './saveToast';
import { useBodyEditor, type BodyEditor } from './useBodyEditor';

export interface Capture {
  open: boolean;
  title: string;
  body: string;
  pinned: boolean;
  titleRef: React.RefObject<HTMLInputElement>;
  editor: BodyEditor;
  /** Header and attachment images of the note being written, and what its images can do. */
  images: ReturnType<typeof useNoteImages>;
  pictures: ReturnType<typeof useCaptureImages>;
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
export function useCapture(): Capture {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinnedDraft] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const editor = useBodyEditor('', setBody);
  const { reset, checklist, focus: focusBody, addTag: tagBody, remind } = editor;
  const images = useNoteImages('');
  const { compose, take, clear, head, attach } = images;

  const openBar = useCallback(() => {
    setOpen(true);
    titleRef.current?.focus();
  }, []);

  // the draft's body carries the header and attachment lines, which the editor does not hold
  const whole = () =>
    joinImages({
      head: head.map(serializeImageToken),
      text: body,
      attach: attach.map(serializeImageToken),
    });
  const latest = useRef<Draft>({ title, body, pinned });
  latest.current = { title, body: whole(), pinned };
  const pictures = useCaptureImages({ title, setTitle, editor, images, openBar });
  const { save: saveImages, clear: clearPictures } = pictures;

  const putBack = useCallback(
    (lost: Draft) => {
      const next = restoreDraft(latest.current, lost);
      setTitle(next.title);
      const { head, text, attach } = splitImages(next.body);
      take(joinImages({ head, text: '', attach }));
      setBody(text);
      reset(text);
      setPinnedDraft(next.pinned);
      setOpen(true);
    },
    [reset, take],
  );

  const save = useCallback(
    async (
      text: string,
      pin: boolean,
      announce: boolean,
      place: ReturnType<typeof newItemPlace>,
      lost?: Draft,
    ) => {
      try {
        await saveImages(text, { ...(pin ? { pinned: true } : {}), ...place });
      } catch (e) {
        // nothing was created, so the text goes back into the bar instead of being lost
        if (lost) putBack(lost);
        toastSaveFailure(failKind(e));
        return;
      }
      if (announce) toast('Note saved');
    },
    [putBack, saveImages],
  );

  const finish = useCallback(
    (announce: boolean) => {
      const text = compose(title, body);
      const draft = latest.current;
      setOpen(false);
      clearPictures(text);
      if (!text.trim()) return;
      setTitle('');
      setBody('');
      clear();
      reset('');
      setPinnedDraft(false);
      void save(text, pinned, announce, newItemPlace(), draft);
    },
    [title, body, pinned, save, reset, compose, clear, clearPictures],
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
    const place = newItemPlace();
    void navigator.clipboard
      .readText()
      .then((text) => (text.trim() ? save(text, false, true, place) : undefined))
      .catch(() => toast('Allow clipboard access to paste'));
  });

  return {
    open,
    title,
    body,
    pinned,
    titleRef,
    editor,
    images,
    pictures,
    setTitle,
    openBar,
    togglePin: () => setPinnedDraft((p) => !p),
    addTag: tagBody,
    addReminder: remind,
    makeChecklist,
    finish,
  };
}
