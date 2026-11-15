import type { ComponentProps } from 'react';
import type { Doc, Note } from '@cache/core';
import { DocCard, type DocHandlers } from '../docs/DocCard';
import { mergeDocs } from '../docs/mergeDocs';
import { TrashedLoginCard } from '../vault/TrashedLoginCard';
import type { TrashedLogin } from '../vault/trashedLogins';
import { NoteCard } from './NoteCard';
import { useMasonry } from './useMasonry';
import type { Layout } from './Filters';

type CardHandlers = Omit<ComponentProps<typeof NoteCard>, 'note'>;

export function NoteGrid({
  notes,
  docs = [],
  docHandlers,
  logins = [],
  onLoginMore,
  layout,
  ...handlers
}: {
  notes: Note[];
  docs?: Doc[];
  docHandlers?: DocHandlers;
  /** Logins in the Trash, by name; empty everywhere else and while secrets are locked. */
  logins?: TrashedLogin[];
  onLoginMore?: (login: TrashedLogin, button: HTMLElement) => void;
  layout: Layout;
} & CardHandlers) {
  const list = layout === 'list';
  const ref = useMasonry<HTMLDivElement>(!list);
  return (
    <div ref={ref} className={`grid${list ? ' list' : ' masonry'}`}>
      {mergeDocs(notes, docs).map((entry) =>
        'checklist' in entry ? (
          <NoteCard key={entry.id} note={entry} {...handlers} />
        ) : (
          docHandlers && <DocCard key={entry.id} doc={entry} {...docHandlers} />
        ),
      )}
      {onLoginMore &&
        logins.map((login) => (
          <TrashedLoginCard key={login.id} login={login} onMore={onLoginMore} />
        ))}
    </div>
  );
}
