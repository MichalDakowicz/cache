import type { ComponentProps } from 'react';
import type { Note } from '@cache/core';
import { NoteCard } from './NoteCard';
import type { Layout } from './Filters';

type CardHandlers = Omit<ComponentProps<typeof NoteCard>, 'note'>;

export function NoteGrid({
  notes,
  layout,
  ...handlers
}: { notes: Note[]; layout: Layout } & CardHandlers) {
  return (
    <div className={`grid${layout === 'list' ? ' list' : ''}`}>
      {notes.map((note) => (
        <NoteCard key={note.id} note={note} {...handlers} />
      ))}
    </div>
  );
}
