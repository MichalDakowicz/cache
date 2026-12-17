import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { extractTags, settleKeptDraft as settleDraft, type Base, type Note } from '@cache/core';
import { createDebouncedSaver } from '../../lib/debouncedSaver';
import { draftStart } from '../../lib/draftStart';
import { baseOf } from '../../lib/noteRows';
import { roundTrip, sameBody } from '../../lib/rowsEdit';
import { createSentTexts, judgeStored } from '../../lib/storedText';
import { onAppState } from '../../native/appState';
import { copyToClipboard } from '../../native/clipboard';
import { noteTouch } from '../lock/activity';
import { isOpen } from '../lock/lockStore';
import { merging } from '../conflict/conflictEngine';
import { registerEditor } from '../conflict/editorRegistry';
import { rowDraftDeps } from '../sync/draftDeps';
import { clearNoteDraft, readNoteDraft, writeNoteDraft } from '../sync/drafts';
import { onFlush } from '../sync/flushRegistry';
import { isForgotten } from '../sync/syncInstance';
import { holdClosing } from './editBody';
import { canonicalBody, takeBody } from './noteFrame';
import { closeNote, setEditorBridge } from './noteNav';
import { failKind, toastSaveFailure } from './saveToast';
import { saveNoteBody } from './saveNoteBody';
import { useTouchHeld } from './touch';
import { useNoteImages } from './useNoteImages';
import { useNotePicks } from './useNotePicks';
import { useRowsEditor } from './useRowsEditor';

const SAVE_DELAY = 300;

/** A note body as the editor writes it back: the title, then the rows as markdown. */
const canonical = (body: string): string => canonicalBody(body, roundTrip);

/**
 * What the editor starts from: the text left unsaved when the app died, if the note has one that
 * differs from what is stored (see `draftStart`: typed on its own base, so the engine can tell if
 * the note moved on since, and a draft of unknown version is parked, never saved over the note).
 */
function startOf(note: Note): { body: string; base: Base | null; restored: boolean } {
  const draft = readNoteDraft(note.id);
  const stored = { body: note.body, base: baseOf(note) };
  const start = draftStart(draft, stored);
  if (start.kind === 'restore') return { body: start.body, base: start.base, restored: true };
  if (draft) clearNoteDraft(note.id);
  return { ...stored, restored: false };
}

/**
 * The open note's title and rows, saved a pause after typing, on leaving and when the app goes
 * to the background. The text the server (or an Undo) gives back replaces the editor's only when
 * nothing typed here is waiting; while typing goes on the local text stays, and `elsewhere` says
 * another device changed the note. Nothing is taken while Cache is locked.
 */
export function useNoteEditor(note: Note) {
  const [start] = useState(() => startOf(note));
  const [first] = useState(() => takeBody(start.body));
  const images = useNoteImages(start.body);
  const [title, setTitleState] = useState(first.title);
  const [tags, setTags] = useState(() => extractTags(start.body));
  const [elsewhere, setElsewhere] = useState(false);
  /** Counts the times the saver went idle: the stored copy may have caught up while it wrote. */
  const [idle, setIdle] = useState(0);
  const base = useRef(start.base);
  const titleRef = useRef(title);
  /** The texts this editor sent to be saved: what a copy of the note that comes back may equal. */
  const [sent] = useState(() => createSentTexts(start.body));
  /** The stored text as this effect last saw it: only a change since then came from elsewhere. */
  const seen = useRef(note.body);
  const id = note.id;
  const touching = useTouchHeld();

  const bodyRef = useRef<() => string>(() => '');
  const saver = useMemo(
    () =>
      createDebouncedSaver(
        async (body) => {
          const unsend = sent.add(body);
          try {
            await saveNoteBody(id, body, base.current);
          } catch (e) {
            unsend();
            throw e;
          }
          settleDraft(
            rowDraftDeps('notes', id),
            `note:${id}`,
            () => readNoteDraft(id)?.body === body,
            () => clearNoteDraft(id),
          );
        },
        SAVE_DELAY,
        (error) => {
          // a wipe drops what was typed on purpose: it is not a failure to tell
          if (isForgotten()) return;
          const kind = failKind(error);
          const text = bodyRef.current();
          toastSaveFailure(
            kind,
            kind === 'permanent' ? () => void copyToClipboard(text) : undefined,
          );
        },
        note.body,
        () => setIdle((n) => n + 1),
      ),
    [id],
  );

  /** The one way typed text reaches the saver: only an open Cache takes it, and a draft keeps it. */
  const queue = useCallback(
    (body: string) => {
      if (!isOpen()) return;
      writeNoteDraft(id, body, base.current);
      saver.set(body);
    },
    [id, saver],
  );

  const onChange = useCallback(
    (rest: string) => {
      const body = images.compose(titleRef.current, rest);
      setTags(extractTags(body));
      queue(body);
    },
    [queue, images.compose],
  );
  const editor = useRowsEditor(first.rest, onChange);
  bodyRef.current = () => images.compose(titleRef.current, editor.read());

  const setTitle = (text: string) => {
    if (!isOpen()) return;
    titleRef.current = text;
    setTitleState(text);
    noteTouch();
    const body = bodyRef.current();
    setTags(extractTags(body));
    queue(body);
  };

  /** Puts a whole text into the editor (Add tag…) and saves it. */
  const apply = useCallback(
    (body: string) => {
      if (!isOpen() || body === bodyRef.current()) return;
      const next = images.take(body);
      titleRef.current = next.title;
      setTitleState(next.title);
      setTags(extractTags(body));
      // a change to header or attachment lines leaves the rows as they were and announces nothing
      queue(body);
      editor.write(next.rest);
    },
    [editor, images.take, queue],
  );

  // what the menus need from this note while it is open
  useEffect(() => {
    setEditorBridge({ id, read: () => bodyRef.current(), flush: saver.flush, apply });
    return () => setEditorBridge(null);
  }, [id, saver, apply]);

  // what a conflict choice or Discard does to the note while it is open
  useEffect(
    () =>
      registerEditor('notes', id, {
        read: () => bodyRef.current(),
        replace: (body) => {
          const next = images.take(body);
          titleRef.current = next.title;
          setTitleState(next.title);
          editor.reset(next.rest);
          setTags(extractTags(body));
        },
        rebase: (version) => {
          base.current = version;
        },
        flush: saver.flush,
        close: closeNote,
      }),
    [id, saver, editor, images.take],
  );

  // text left over from a killed app goes to be saved again once the note is open
  useEffect(() => {
    if (start.restored) saver.set(start.body);
  }, [saver]);

  // the note changed somewhere else (a pull, an Undo): take it in unless typing is waiting, a
  // finger is on the screen (a drag of the caret), or the note shows a merge that can be undone
  useEffect(() => {
    if (touching || merging.get().has(`notes:${id}`)) return;
    const move = judgeStored({
      same: sameBody(bodyRef.current(), note.body, canonical),
      changed: note.body !== seen.current,
      ours: sent.has(note.body),
      busy: saver.busy(),
    });
    seen.current = note.body;
    if (move === 'same') {
      // the text is the stored one: the next save is judged against this version, not an older one
      if (!saver.busy()) {
        base.current = baseOf(note) ?? base.current;
        sent.settle(note.body);
      }
      setElsewhere(false);
      return;
    }
    // typing goes on: the local text stays and the engine merges or parks it on save
    if (move === 'elsewhere') setElsewhere(true);
    if (move !== 'take') return;
    base.current = baseOf(note);
    saver.known(note.body);
    // only this text can come back now: an older one of ours coming back is another device's
    sent.settle(note.body);
    const next = images.take(note.body);
    titleRef.current = next.title;
    setTitleState(next.title);
    editor.reset(next.rest);
    setTags(extractTags(note.body));
    setElsewhere(false);
  }, [note.body, note.updatedAt, touching, idle]);

  // typing waits a pause to be saved; going to the background must not wait
  useEffect(() => onAppState((active) => active || void saver.flush()), [saver]);
  useEffect(() => onFlush(saver.flush), [saver]);

  useEffect(
    () => () => {
      const done = saver.flush();
      // a picture that lands after this note was closed edits the text as this save left it
      holdClosing(id, done);
      void done.then(() => saver.dispose());
    },
    [saver],
  );

  const picks = useNotePicks(id, editor);
  return { title, setTitle, editor, tags, elsewhere, flush: saver.flush, images, picks };
}
