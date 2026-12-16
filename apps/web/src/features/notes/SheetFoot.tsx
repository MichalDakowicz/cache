import { type Note, savedLabel, editedLabel } from '@cache/core';
import { NoteIcon } from './noteIcons';
import type { NoteActions } from './useNoteActions';

interface Props {
  note: Note;
  inTrash: boolean;
  /** The server refused this note's edit: the foot says so instead of when it was edited. */
  refused: boolean;
  /** Another device changed the note while typing here goes on. */
  elsewhere: boolean;
  actions: NoteActions;
  onRemind: () => void;
  onAddImage: () => void;
  onMakeDoc: () => void;
  onMore: (note: Note, button: HTMLElement) => void;
  onCopy: () => void;
  onClose: () => void;
}

/** The sheet's bottom row: pin, remind, doc, copy, archive and more on the left, edited time and Close. */
export function SheetFoot({
  note,
  inTrash,
  refused,
  elsewhere,
  actions,
  onRemind,
  onAddImage,
  onMakeDoc,
  onMore,
  onCopy,
  onClose,
}: Props) {
  return (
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
          <button className="icon-btn sm" title="Remind me" onClick={onRemind}>
            <NoteIcon name="clock" />
          </button>
          <button className="icon-btn sm" title="Make it a doc" onClick={onMakeDoc}>
            <NoteIcon name="doc" />
          </button>
          <button
            className="icon-btn sm"
            title="Add image"
            // the caret stays where the image is to go
            onMouseDown={(e) => e.preventDefault()}
            onClick={onAddImage}
          >
            <NoteIcon name="image" />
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
      <button className="icon-btn sm" title="More" onClick={(e) => onMore(note, e.currentTarget)}>
        <NoteIcon name="more" />
      </button>
      <button
        className="icon-btn sm"
        title="Copy text"
        aria-label="Copy text"
        onClick={() => onCopy()}
      >
        <NoteIcon name="copy" />
      </button>
      <span className="grow" />
      <span className="dim">{savedLabel(refused, editedLabel(note.updatedAt), elsewhere)}</span>
      <button className="pill" onClick={onClose}>
        Close
      </button>
    </div>
  );
}
