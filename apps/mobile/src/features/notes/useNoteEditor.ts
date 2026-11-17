import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { extractTags, joinNote, splitNote, type Note } from '@cache/core';
import { createDebouncedSaver } from '../../lib/debouncedSaver';
import { baseOf } from '../../lib/noteRows';
import { onAppState } from '../../native/appState';
import { noteTouch } from '../lock/activity';
import { setEditorBridge } from './noteNav';
import { failKind, toastSaveFailure } from './saveToast';
import { saveNoteBody } from './saveNoteBody';
import { useRowsEditor } from './useRowsEditor';

const SAVE_DELAY = 300;

/**
 * The open note's title and rows, saved a pause after typing, on leaving and when the app goes
 * to the background. The text the server (or an Undo) gives back replaces the editor's only when
 * nothing typed here is waiting.
 */
export function useNoteEditor(note: Note) {
  const first = useRef(splitNote(note.body));
  const [title, setTitleState] = useState(first.current.title);
  const [tags, setTags] = useState(() => extractTags(note.body));
  const base = useRef(baseOf(note));
  const titleRef = useRef(title);
  const id = note.id;

  const saver = useMemo(
    () =>
      createDebouncedSaver(
        (body) => saveNoteBody(id, body, base.current),
        SAVE_DELAY,
        (error) => toastSaveFailure(failKind(error)),
      ),
    [id],
  );

  const bodyRef = useRef<() => string>(() => '');
  const onChange = useCallback(
    (rest: string) => {
      const body = joinNote(titleRef.current, rest);
      setTags(extractTags(body));
      saver.set(body);
    },
    [saver],
  );
  const editor = useRowsEditor(first.current.rest, onChange);
  bodyRef.current = () => joinNote(titleRef.current, editor.read());

  const setTitle = (text: string) => {
    titleRef.current = text;
    setTitleState(text);
    noteTouch();
    const body = bodyRef.current();
    setTags(extractTags(body));
    saver.set(body);
  };

  /** Puts a whole text into the editor (Add tag…) and saves it. */
  const apply = useCallback(
    (body: string) => {
      const next = splitNote(body);
      titleRef.current = next.title;
      setTitleState(next.title);
      editor.reset(next.rest);
      setTags(extractTags(body));
      saver.set(body);
    },
    [editor, saver],
  );

  // what the menus need from this note while it is open
  useEffect(() => {
    setEditorBridge({ id, read: () => bodyRef.current(), flush: saver.flush, apply });
    return () => setEditorBridge(null);
  }, [id, saver, apply]);

  // the note changed somewhere else (a pull, an Undo): take it in unless typing is waiting
  useEffect(() => {
    if (saver.busy() || bodyRef.current() === note.body) return;
    base.current = baseOf(note);
    const next = splitNote(note.body);
    titleRef.current = next.title;
    setTitleState(next.title);
    editor.reset(next.rest);
    setTags(extractTags(note.body));
  }, [note.body, note.updatedAt]);

  // typing waits a pause to be saved; going to the background must not wait
  useEffect(() => onAppState((active) => active || void saver.flush()), [saver]);

  useEffect(() => () => void saver.flush().then(() => saver.dispose()), [saver]);

  return { title, setTitle, editor, tags, flush: saver.flush };
}
