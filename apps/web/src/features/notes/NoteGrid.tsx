import type { ComponentProps } from 'react';
import type { Doc, Note } from '@cache/core';
import type { Placed } from '../../lib/workspaceView';
import { DocCard, type DocHandlers } from '../docs/DocCard';
import { mergeDocs } from '../docs/mergeDocs';
import { TrashedLoginCard } from '../vault/TrashedLoginCard';
import type { TrashedLogin } from '../vault/trashedLogins';
import { NoteCard } from './NoteCard';
import { useMasonry } from './useMasonry';
import type { Layout } from './Filters';

type CardHandlers = Omit<ComponentProps<typeof NoteCard>, 'note' | 'workspaceName'>;

export function NoteGrid({
  notes,
  docs = [],
  docHandlers,
  logins = [],
  onLoginMore,
  placeName,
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
  /** Archive and Trash: names the workspace of a card while there is more than one. */
  placeName?: (item: Placed) => string;
} & CardHandlers) {
  const list = layout === 'list';
  const ref = useMasonry<HTMLDivElement>(!list);
  return (
    <div ref={ref} className={`grid${list ? ' list' : ' masonry'}`}>
      {mergeDocs(notes, docs).map((entry) =>
        'checklist' in entry ? (
          <NoteCard key={entry.id} note={entry} workspaceName={placeName?.(entry)} {...handlers} />
        ) : (
          docHandlers && (
            <DocCard
              key={entry.id}
              doc={entry}
              workspaceName={placeName?.(entry)}
              {...docHandlers}
            />
          )
        ),
      )}
      {onLoginMore &&
        logins.map((login) => (
          <TrashedLoginCard key={login.id} login={login} onMore={onLoginMore} />
        ))}
    </div>
  );
}
