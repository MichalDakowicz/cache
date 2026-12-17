import { docExcerpt, type Doc, badgeLabel, editedShort } from '@cache/core';
import { ConflictMark } from '../conflict/ConflictMark';
import { useConflicted } from '../conflict/useConflicted';
import { DocIcon } from './docIcons';

export interface DocHandlers {
  onOpen: (doc: Doc) => void;
  onMore: (doc: Doc, button: HTMLElement) => void;
}

export function DocCard({
  doc,
  onOpen,
  onMore,
  workspaceName,
}: {
  doc: Doc;
  /** Trash only: which workspace it is from, shown faintly. */
  workspaceName?: string | undefined;
} & DocHandlers) {
  const conflicted = useConflicted('docs', doc.id);
  const meta = [...doc.tags.map((t) => `#${t}`), editedShort(doc.updatedAt)];
  const excerpt = docExcerpt(doc.body);
  return (
    <article
      className="note"
      data-ctx="doc"
      data-doc-id={doc.id}
      data-drag-table={doc.trashedAt ? undefined : 'docs'}
      data-drag-id={doc.id}
      data-ai-excluded={doc.aiExcluded || undefined}
      onClick={() => onOpen(doc)}
    >
      <div className="actions">
        <button
          className="icon-btn sm"
          title="More"
          onClick={(e) => {
            e.stopPropagation();
            onMore(doc, e.currentTarget);
          }}
        >
          <DocIcon name="more" />
        </button>
      </div>
      <span className="doc-badge">
        <DocIcon name="doc" />
        {badgeLabel(doc.body)}
      </span>
      {doc.title && <h3>{doc.title}</h3>}
      {excerpt && <p>{excerpt}</p>}
      {conflicted ? (
        <ConflictMark />
      ) : (
        <div className="meta">
          {meta.map((text, i) => (
            <span key={text}>{i > 0 ? `· ${text}` : text}</span>
          ))}
          {workspaceName && <span className="ws-tag">· {workspaceName}</span>}
          {doc.aiExcluded && (
            <span className="kept" role="img" aria-label="Kept out of AI" title="Kept out of AI">
              <DocIcon name="eye-off" />
            </span>
          )}
        </div>
      )}
    </article>
  );
}
