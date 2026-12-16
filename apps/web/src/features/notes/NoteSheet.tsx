import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { extractTags, type Note, rowLink, isRefused, splitImages, splitNote } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import { useRetryTriggers } from '../docs/useRetryTriggers';
import { SplitView } from '../conflict/SplitView';
import { useSplit } from '../conflict/useSplit';
import { useWiden } from '../conflict/widen';
import { baseOf } from '../sync/bases';
import { useRefusedRows } from '../sync/useRefusedRows';
import { ImageAttach } from '../images/ImageAttach';
import { ImageHeader } from '../images/ImageHeader';
import { ImageViewer } from '../images/ImageViewer';
import type { Base } from '../sync/writes';
import { Backlinks } from './Backlinks';
import { BodyEditor } from './BodyEditor';
import { LinkRow } from './LinkRow';
import { noteSavers } from './noteSavers';
import { returnFocus } from './returnFocus';
import { SheetFoot } from './SheetFoot';
import { grow, shrink } from './sheetMotion';
import { useNoteFinder } from './useNoteFinder';
import type { Resume } from './resume';
import type { NoteActions } from './useNoteActions';
import { useLeaveFlush } from './useLeaveFlush';
import { useNoteImages } from './useNoteImages';
import { useSheetImages } from './useSheetImages';
import { useBodyEditor } from './useBodyEditor';
import { useSheetLinks } from './useSheetLinks';
import { useSheetEditor } from './useSheetEditor';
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
  /** Resolves once the edit is in this device's queue; `base` is the version this sheet opened on. */
  onSave: (id: string, body: string, base: Base | null) => Promise<void>;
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
  // the version this sheet opened on: its saves are judged against it for as long as it is open
  const [base] = useState(() => baseOf(state.opened));
  const entry = noteSavers.acquire(id, (body, on) => saveNow.current(id, body, on), base);
  const pending = entry.saver;
  const [start] = useState(() => pending.peek() ?? state.opened.body);
  const [tags, setTags] = useState(() => extractTags(start));
  const [link, setLink] = useState(() => rowLink(start));
  const refused = isRefused(useRefusedRows(), 'notes', id);
  const split = useSplit('notes', id);
  useWiden(root, !!split);
  const picker = useWikiPicker(notes, id);
  // header and attachment lines stay outside the title and editor
  const [shown] = useState(() => splitNote(splitImages(start).text));
  const images = useNoteImages(start);
  const editor = useBodyEditor(shown.rest, () => changed(), picker.ask);
  picker.bind(editor.insertLink);
  useNoteFinder(root, !closing);
  useSheetResume(id, bodyRef, editor, closing, restore);

  const pictures = useSheetImages({
    id,
    start,
    images,
    editor,
    title: titleRef,
    root,
    entry,
    write: (body) => saveNow.current(id, body, entry.base),
  });
  const { read } = pictures;
  const elsewhere = useSheetEditor({
    id,
    title: titleRef,
    root,
    editor,
    entry,
    images,
    read,
    flush: pending.flush,
    close: onClose,
    setTags,
    setLink,
  });

  useLayoutEffect(() => {
    if (titleRef.current) titleRef.current.textContent = shown.title;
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

  useLeaveFlush(pending);
  useRetryTriggers(pending.retryNow);

  const changed = () => {
    const text = read();
    setTags(extractTags(text));
    setLink(rowLink(text));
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
        className={split ? 'sheet wide' : 'sheet'}
        role="dialog"
        aria-label="Note"
        {...pictures.handlers}
        data-tint={note.tint ?? undefined}
        data-ai-excluded={note.aiExcluded || undefined}
      >
        <ImageHeader images={images.head} ops={pictures.ops} />
        <h2
          ref={titleRef}
          className="sheet-title"
          contentEditable="plaintext-only"
          spellCheck={false}
          onInput={changed}
          onClick={links.onTitleClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              editor.focus('start');
            }
          }}
        />
        <div className="body" ref={bodyRef} onClick={links.onClick} onKeyDown={links.onKeyDown}>
          <BodyEditor editor={editor} images={pictures.ops} />
        </div>
        {link && <LinkRow url={link.url} ask={link.ask && !inTrash} typing />}
        <Backlinks note={note} notes={notes} onOpen={onOpenNote} />
        <ImageAttach images={images.attach} ops={pictures.ops} />
        <div className="tags">
          {tags.map((tag) => (
            <span className="tag" key={tag}>{`#${tag}`}</span>
          ))}
          <button className="tag add" onClick={editor.addTag}>
            + tag
          </button>
        </div>
        <SheetFoot
          note={note}
          inTrash={inTrash}
          refused={refused}
          elsewhere={elsewhere}
          actions={actions}
          onRemind={editor.remind}
          onAddImage={pictures.pick}
          onMakeDoc={() => actions.makeDoc(note, read())}
          onMore={onMore}
          onCopy={() => actions.copy({ ...note, body: read() })}
          onClose={onClose}
        />
        {split && <SplitView data={split} />}
      </div>
      <ImageViewer viewer={pictures.viewer} ops={pictures.ops} />
    </>
  );
}
