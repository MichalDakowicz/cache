import {
  type Note,
  ageLabel,
  attachLabel,
  bulletLines,
  cardParts,
  reminderLabel,
} from '@cache/core';
import { ConflictMark } from '../conflict/ConflictMark';
import { useConflicted } from '../conflict/useConflicted';
import { CardPics } from '../images/CardPics';
import { LinkedText } from './LinkedText';
import { LinkRow } from './LinkRow';
import { NoteIcon } from './noteIcons';
import { useCut } from './useCut';

interface Props {
  note: Note;
  onOpen: (note: Note, card: HTMLElement) => void;
  onPin: (note: Note) => void;
  onMore: (note: Note, button: HTMLElement) => void;
  onLink: (title: string) => void;
  inTrash: boolean;
  /** Archive and Trash only: which workspace it is from, shown faintly. */
  workspaceName?: string | undefined;
}

export function NoteCard({ note, onOpen, onPin, onMore, onLink, inTrash, workspaceName }: Props) {
  const { title, blocks, link, askTitle, pics, firstTextPic, attachCount } = cardParts(note);
  const pictured = pics.length > 0 || firstTextPic !== null;
  const body = useCut<HTMLDivElement>();
  const conflicted = useConflicted('notes', note.id);
  const done = note.checklist.filter((i) => i.checked).length;
  const meta = [
    ...(note.checklist.length ? [`${done} of ${note.checklist.length}`] : []),
    ...note.tags.map((t) => `#${t}`),
    note.remindAt ? reminderLabel(note.remindAt) : ageLabel(note.updatedAt),
    ...(attachCount ? [attachLabel(attachCount)] : []),
  ];

  return (
    <article
      className={`note${note.pinned ? ' pinned' : ''}${pictured ? ' with-pics' : ''}`}
      data-ctx="note"
      data-note-id={note.id}
      data-drag-table={inTrash ? undefined : 'notes'}
      data-drag-id={note.id}
      tabIndex={-1}
      data-tint={note.tint ?? undefined}
      data-ai-excluded={note.aiExcluded || undefined}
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
      <CardPics pics={pics} firstTextPic={firstTextPic} />
      {title && (
        <h3>
          <LinkedText text={title} />
        </h3>
      )}
      {blocks.length > 0 && (
        <div className="body" ref={body}>
          {blocks.map((block, i) => {
            if (block.kind === 'rule') return <hr key={i} />;
            if (block.kind === 'code')
              return (
                <div key={i} className="code">
                  {block.text}
                </div>
              );
            if (block.kind === 'text') {
              return (
                <p key={i}>
                  <LinkedText text={bulletLines(block.text)} onWiki={onLink} />
                </p>
              );
            }
            return (
              <ul key={i} className="checks">
                {block.items.map((item, j) => (
                  <li
                    key={j}
                    className={item.done ? 'done' : undefined}
                    style={item.level ? { marginLeft: item.level * 16 } : undefined}
                  >
                    {item.text}
                  </li>
                ))}
              </ul>
            );
          })}
        </div>
      )}
      {link && <LinkRow url={link} ask={askTitle && !inTrash} />}
      {conflicted ? (
        <ConflictMark />
      ) : (
        <div className="meta">
          {meta.map((text, i) => (
            <span key={text}>{i > 0 && !text.startsWith('Reminder') ? `· ${text}` : text}</span>
          ))}
          {workspaceName && <span className="ws-tag">· {workspaceName}</span>}
          {note.aiExcluded && (
            <span className="kept" role="img" aria-label="Kept out of AI" title="Kept out of AI">
              <NoteIcon name="eye-off" />
            </span>
          )}
        </div>
      )}
    </article>
  );
}
