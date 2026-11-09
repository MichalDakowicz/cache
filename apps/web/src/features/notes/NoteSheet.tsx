import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { extractTags } from '@cache/core';
import type { Note } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import { editedLabel, joinNote, splitNote, toChecklist } from './noteText';
import { NoteIcon } from './noteIcons';
import { grow, shrink } from './sheetMotion';
import type { NoteActions } from './useNoteActions';
import type { SheetState } from './useNoteSheet';

const SAVE_DELAY = 600;

interface Props {
  state: SheetState;
  live: Note | undefined;
  actions: NoteActions;
  inTrash: boolean;
  onSave: (id: string, body: string) => void;
  onMore: (note: Note, button: HTMLElement) => void;
  onClose: () => void;
  onDone: () => void;
}

export function NoteSheet({
  state,
  live,
  actions,
  inTrash,
  onSave,
  onMore,
  onClose,
  onDone,
}: Props) {
  const note = live ?? state.opened;
  const root = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [tags, setTags] = useState(() => extractTags(state.opened.body));
  const { from, closing } = state;
  const id = state.opened.id;

  const read = () => joinNote(titleRef.current?.innerText ?? '', bodyRef.current?.innerText ?? '');
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    onSave(id, read());
  }, [id, onSave]);

  useLayoutEffect(() => {
    const parts = splitNote(state.opened.body);
    if (titleRef.current) titleRef.current.textContent = parts.title;
    if (bodyRef.current) bodyRef.current.textContent = parts.rest;
    from.style.visibility = 'hidden';
    if (root.current) grow(root.current, from);
    bodyRef.current?.focus();
    // opens once per note; from here the draft lives in the DOM
  }, []);

  useEffect(() => {
    if (!closing || !root.current) return;
    flush();
    const card = document.querySelector<HTMLElement>(`[data-note-id="${id}"]`);
    void shrink(root.current, card).then(() => {
      from.style.visibility = '';
      if (card) card.style.visibility = '';
      onDone();
    });
  }, [closing, flush, from, id, onDone]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const changed = () => {
    dirty.current = true;
    setTags(extractTags(read()));
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY);
  };

  useAppEvent('checklist', () => {
    if (!bodyRef.current) return;
    bodyRef.current.textContent = toChecklist(bodyRef.current.innerText);
    changed();
  });

  const addTag = () => {
    const el = bodyRef.current;
    if (!el) return;
    const text = el.innerText.replace(/\s+$/, '');
    el.textContent = `${text}${text ? ' ' : ''}#`;
    el.focus();
    getSelection()?.selectAllChildren(el);
    getSelection()?.collapseToEnd();
    changed();
  };

  return (
    <>
      <div className={`scrim${closing ? '' : ' show'}`} onClick={onClose} />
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
              bodyRef.current?.focus();
            }
          }}
        />
        <div
          ref={bodyRef}
          className="body"
          contentEditable="plaintext-only"
          spellCheck={false}
          onInput={changed}
        />
        <div className="tags">
          {tags.map((tag) => (
            <span className="tag" key={tag}>{`#${tag}`}</span>
          ))}
          <button className="tag add" onClick={addTag}>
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
