import type { ComponentProps } from 'react';
import type { Doc, Note } from '@cache/core';
import { DocCard, type DocHandlers } from '../docs/DocCard';
import { mergeDocs } from '../docs/mergeDocs';
import { NoteCard } from './NoteCard';
import type { Layout } from './Filters';

type CardHandlers = Omit<ComponentProps<typeof NoteCard>, 'note'>;

export function NoteGrid({
  notes,
  docs = [],
  docHandlers,
  layout,
  ...handlers
}: {
  notes: Note[];
  docs?: Doc[];
  docHandlers?: DocHandlers;
  layout: Layout;
} & CardHandlers) {
  return (
    <div className={`grid${layout === 'list' ? ' list' : ''}`}>
      {mergeDocs(notes, docs).map((entry) =>
        'checklist' in entry ? (
          <NoteCard key={entry.id} note={entry} {...handlers} />
        ) : (
          docHandlers && <DocCard key={entry.id} doc={entry} {...docHandlers} />
        ),
      )}
    </div>
  );
}
