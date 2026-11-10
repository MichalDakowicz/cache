import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { extractTags } from '@cache/core';
import type { Note } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import { Backlinks } from './Backlinks';
import { BodyEditor } from './BodyEditor';
import { editedLabel, joinNote, splitForSheet } from './noteText';
import { NoteIcon } from './noteIcons';
import { grow, shrink } from './sheetMotion';
import type { Resume } from './resume';
import type { NoteActions } from './useNoteActions';
import { useBodyEditor } from './useBodyEditor';
import { useSheetLinks } from './useSheetLinks';
import { useSheetResume } from './useSheetResume';
import { useWikiPicker } from './useWikiPicker';
import { clearWikilinks, paintWikilinks } from './wikiHighlight';
import type { SheetState } from './useNoteSheet';

const SAVE_DELAY = 600;

interface Props {
  state: SheetState;
  live: Note | undefined;
  notes: Note[];
  restore: Resume | null;
  actions: NoteActions;
  inTrash: boolean;
  onSave: (id: string, body: string) => void;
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
  const dirty = useRef(false);
  const closed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [tags, setTags] = useState(() => extractTags(state.opened.body));
  const { from, closing } = state;
  const id = state.opened.id;
  const picker = useWikiPicker(notes, id);
  const editor = useBodyEditor(splitForSheet(state.opened.body).rest, () => changed(), picker.ask);
  picker.bind(editor.insertLink);
  useSheetResume(id, bodyRef, editor, closing, restore);

  const read = () => joinNote(titleRef.current?.innerText ?? '', editor.read());
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    onSave(id, read());
  }, [id, onSave]);

  useLayoutEffect(() => {
    if (titleRef.current) titleRef.current.textContent = splitForSheet(state.opened.body).title;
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
    flush();
    const card = document.querySelector<HTMLElement>(`[data-note-id="${id}"]`);
    const rect = card?.getBoundingClientRect();
    const onScreen = !!rect && rect.width > 0 && rect.bottom > 0 && rect.top < innerHeight;
    void shrink(root.current, onScreen && !state.swap ? card : null).then(() => {
      if (from) from.style.visibility = '';
      if (card) card.style.visibility = '';
      onDone();
    });
  }, [closing, flush, from, id, onDone, state.swap]);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      clearWikilinks();
    },
    [],
  );

  const changed = () => {
    dirty.current = true;
    setTags(extractTags(read()));
    paintWikilinks(root.current);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY);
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
                onClick={() => {
                  clearTimeout(timer.current);
                  dirty.current = false;
                  actions.makeDoc(note, read());
                }}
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
