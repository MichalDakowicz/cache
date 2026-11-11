import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { extractTags } from '@cache/core';
import type { Note } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import { useRetryTriggers } from '../docs/useRetryTriggers';
import { firstLink } from '../../lib/links';
import { Backlinks } from './Backlinks';
import { BodyEditor } from './BodyEditor';
import { editedLabel, joinNote, splitNote } from './noteText';
import { LinkRow } from './LinkRow';
import { NoteIcon } from './noteIcons';
import { noteSavers } from './noteSavers';
import { returnFocus } from './returnFocus';
import { grow, shrink } from './sheetMotion';
import type { Resume } from './resume';
import type { NoteActions } from './useNoteActions';
import { useBodyEditor } from './useBodyEditor';
import { useSheetLinks } from './useSheetLinks';
import { useSheetResume } from './useSheetResume';
import { useWikiPicker } from './useWikiPicker';
import { clearWikilinks, paintWikilinks } from './wikiHighlight';
import type { SheetState } from './useNoteSheet';

interface Props {
  state: SheetState;
  live: Note | undefined;
  notes: Note[];
  restore: Resume | null;
  actions: NoteActions;
  inTrash: boolean;
  /** Resolves once the edit is on the server, rejects when it is not. */
  onSave: (id: string, body: string) => Promise<void>;
  onMore: (note: Note, button: HTMLElement) => void;
  onClose: () => void;
  onDone: () => void;
  onOpenNote: (note: Note) => void;
  onLink: (title: string) => void;
}

export function NoteSheet({
  state,
  live,
  notes,
  restore,
  actions,
  inTrash,
  onSave,
  onMore,
  onClose,
  onDone,
  onOpenNote,
  onLink,
}: Props) {
  const note = live ?? state.opened;
  const root = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closed = useRef(false);
  const saveNow = useRef(onSave);
  saveNow.current = onSave;
  const { from, closing } = state;
  const id = state.opened.id;
  // one saver per note for the page: unsaved text from an earlier visit is where this one starts
  const entry = noteSavers.acquire(id, (body) => saveNow.current(id, body));
  const pending = entry.saver;
  const [start] = useState(() => pending.peek() ?? state.opened.body);
  const [tags, setTags] = useState(() => extractTags(start));
  const [link, setLink] = useState(() => firstLink(start)?.url ?? null);
  const picker = useWikiPicker(notes, id);
  const editor = useBodyEditor(splitNote(start).rest, () => changed(), picker.ask);
  picker.bind(editor.insertLink);
  useSheetResume(id, bodyRef, editor, closing, restore);

  const read = () => joinNote(titleRef.current?.innerText ?? '', editor.read());

  useLayoutEffect(() => {
    if (titleRef.current) titleRef.current.textContent = splitNote(start).title;
    if (from) from.style.visibility = 'hidden';
    if (root.current) grow(root.current, from);
    if (!restore) editor.focus();
    paintWikilinks(root.current);
    // opens once per note; from here the draft lives in the DOM
  }, []);

  useEffect(() => {
    // once only: a changed onSave (new notes) must not restart the animation or call onDone twice
    if (!closing || closed.current || !root.current) return;
    closed.current = true;
    void pending.flush();
    const card = document.querySelector<HTMLElement>(`[data-note-id="${id}"]`);
    const rect = card?.getBoundingClientRect();
    const onScreen = !!rect && rect.width > 0 && rect.bottom > 0 && rect.top < innerHeight;
    void shrink(root.current, onScreen && !state.swap ? card : null).then(() => {
      if (from) from.style.visibility = '';
      if (card) card.style.visibility = '';
      returnFocus(root.current, id, state.swap);
      onDone();
    });
  }, [closing, pending, from, id, onDone, state.swap]);

  useEffect(() => {
    const release = noteSavers.mount(entry);
    return () => {
      void pending.flush();
      clearWikilinks();
      release();
    };
  }, [entry, pending]);

  useEffect(() => {
    const flushNow = () => pending.leave();
    const hidden = () => document.visibilityState === 'hidden' && flushNow();
    addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [pending]);

  useRetryTriggers(pending.retryNow);

  const changed = () => {
    const text = read();
    setTags(extractTags(text));
    setLink(firstLink(text)?.url ?? null);
    paintWikilinks(root.current);
    pending.set(text);
  };

  const asked = useRef(0);
  useEffect(() => {
    if (state.remind === asked.current) return;
    asked.current = state.remind;
    editor.remind();
    // each ask adds one line
  }, [state.remind]);

  useAppEvent('checklist', editor.checklist);
  useAppEvent('link-note', editor.linkHere);

  const links = useSheetLinks(onLink);

  return (
    <>
      <div className={`scrim${closing && !state.swap ? '' : ' show'}`} onClick={onClose} />
      <div
        ref={root}
        className="sheet"
        role="dialog"
        aria-label="Note"
        data-tint={note.tint ?? undefined}
      >
        <h2
          ref={titleRef}
          className="sheet-title"
          contentEditable="plaintext-only"
          spellCheck={false}
          onInput={changed}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              editor.focus('start');
            }
          }}
        />
        <div className="body" ref={bodyRef} onClick={links.onClick} onKeyDown={links.onKeyDown}>
          <BodyEditor editor={editor} />
        </div>
        {link && <LinkRow url={link} typing />}
        <Backlinks note={note} notes={notes} onOpen={onOpenNote} />
        <div className="tags">
          {tags.map((tag) => (
            <span className="tag" key={tag}>{`#${tag}`}</span>
          ))}
          <button className="tag add" onClick={editor.addTag}>
            + tag
          </button>
        </div>
        <div className="sheet-foot">
          {!inTrash && (
            <>
              <button
                className={`icon-btn sm${note.pinned ? ' on' : ''}`}
                title={note.pinned ? 'Unpin' : 'Pin'}
                onClick={() => actions.pin(note)}
              >
                <NoteIcon name="pin" />
              </button>
              <button className="icon-btn sm" title="Remind me" onClick={editor.remind}>
                <NoteIcon name="clock" />
              </button>
              <button
                className="icon-btn sm"
                title="Make it a doc"
                onClick={() => actions.makeDoc(note, read())}
              >
                <NoteIcon name="doc" />
              </button>
              <button
                className="icon-btn sm"
                title={note.archivedAt ? 'Unarchive' : 'Archive'}
                onClick={() => (note.archivedAt ? actions.unarchive(note) : actions.archive(note))}
              >
                <NoteIcon name="archive" />
              </button>
            </>
          )}
          <button
            className="icon-btn sm"
            title="More"
            onClick={(e) => onMore(note, e.currentTarget)}
          >
            <NoteIcon name="more" />
          </button>
          <span className="grow" />
          <span className="dim">{editedLabel(note.updatedAt)}</span>
          <button className="pill" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </>
  );
}
