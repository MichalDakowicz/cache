import { docExcerpt } from '@cache/core';
import type { Doc } from '@cache/core';
import { badgeLabel, editedShort } from './docLabels';
import { DocIcon } from './docIcons';

export interface DocHandlers {
  onOpen: (doc: Doc) => void;
  onMore: (doc: Doc, button: HTMLElement) => void;
}

export function DocCard({ doc, onOpen, onMore }: { doc: Doc } & DocHandlers) {
  const meta = [...doc.tags.map((t) => `#${t}`), editedShort(doc.updatedAt)];
  const excerpt = docExcerpt(doc.body);
  return (
    <article className="note" data-ctx="doc" data-doc-id={doc.id} onClick={() => onOpen(doc)}>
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
      <div className="meta">
        {meta.map((text, i) => (
          <span key={text}>{i > 0 ? `· ${text}` : text}</span>
        ))}
      </div>
    </article>
  );
}
