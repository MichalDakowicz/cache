import { toggleChecklistItem } from '@cache/core';
import type { Note } from '@cache/core';
import { ageLabel, bulletLines, cardParts, checklistLevels, reminderLabel } from './noteText';
import { NoteIcon } from './noteIcons';
import { splitWikilinks } from './wikiText';

interface Props {
  note: Note;
  onOpen: (note: Note, card: HTMLElement) => void;
  onPin: (note: Note) => void;
  onMore: (note: Note, button: HTMLElement) => void;
  onBody: (note: Note, body: string) => void;
  onLink: (title: string) => void;
  inTrash: boolean;
}

export function NoteCard({ note, onOpen, onPin, onMore, onBody, onLink, inTrash }: Props) {
  const { title, text, code, link } = cardParts(note);
  const levels = checklistLevels(note.body);
  const done = note.checklist.filter((i) => i.checked).length;
  const meta = [
    ...(note.checklist.length ? [`${done} of ${note.checklist.length}`] : []),
    ...note.tags.map((t) => `#${t}`),
    note.remindAt ? reminderLabel(note.remindAt) : ageLabel(note.updatedAt),
  ];

  return (
    <article
      className={`note${note.pinned ? ' pinned' : ''}`}
      data-ctx="note"
      data-note-id={note.id}
      tabIndex={-1}
      data-tint={note.tint ?? undefined}
      onClick={(e) => onOpen(note, e.currentTarget)}
    >
      <div className="actions">
        {!inTrash && (
          <button
            className="icon-btn sm pin"
            title={note.pinned ? 'Unpin' : 'Pin'}
            onClick={(e) => {
              e.stopPropagation();
              onPin(note);
            }}
          >
            <NoteIcon name="pin" />
          </button>
        )}
        <button
          className="icon-btn sm"
          title="More"
          onClick={(e) => {
            e.stopPropagation();
            onMore(note, e.currentTarget);
          }}
        >
          <NoteIcon name="more" />
        </button>
      </div>
      {title && <h3>{title}</h3>}
      {text && (
        <p>
          {splitWikilinks(bulletLines(text)).map((piece, i) =>
            piece.link ? (
              <span
                key={i}
                className="wikilink"
                onClick={(e) => {
                  e.stopPropagation();
                  onLink(piece.link ?? '');
                }}
              >
                {piece.text}
              </span>
            ) : (
              piece.text
            ),
          )}
        </p>
      )}
      {code && <div className="code">{code}</div>}
      {note.checklist.length > 0 && (
        <ul className="checks">
          {note.checklist.map((item) => (
            <li
              key={item.index}
              className={item.checked ? 'done' : undefined}
              style={levels[item.index] ? { marginLeft: levels[item.index]! * 16 } : undefined}
              onClick={(e) => {
                e.stopPropagation();
                if (!inTrash) onBody(note, toggleChecklistItem(note.body, item.index));
              }}
            >
              {item.text}
            </li>
          ))}
        </ul>
      )}
      {link && (
        <div className="link-row">
          <NoteIcon name="link" />
          {link}
        </div>
      )}
      <div className="meta">
        {meta.map((text, i) => (
          <span key={text}>{i > 0 && !text.startsWith('Reminder') ? `· ${text}` : text}</span>
        ))}
      </div>
    </article>
  );
}
