import type { ComponentProps } from 'react';
import { mergeDocs, type Doc, type Note, type TrashedLogin } from '@cache/core';
import { DocCard, type DocHandlers } from '../docs/DocCard';
import { TrashedCard } from '../trash/TrashedCard';
import { NoteCard } from './NoteCard';
import { useMasonry } from './useMasonry';
import type { Layout } from './Filters';

type CardHandlers = Omit<ComponentProps<typeof NoteCard>, 'note' | 'workspaceName'>;

export function NoteGrid({
  notes,
  docs = [],
  docHandlers,
  secrets = [],
  placeName,
  layout,
  ...handlers
}: {
  notes: Note[];
  docs?: Doc[];
  docHandlers?: DocHandlers;
  /** Logins and env files in the Trash, by name; none elsewhere or while secrets are locked. */
  secrets?: {
    items: TrashedLogin[];
    ctx: string;
    onMore: (id: string, button: HTMLElement) => void;
  }[];
  layout: Layout;
  /** Archive and Trash: where a card is from, "School › Maths"; empty says nothing. */
  placeName?: (item: Note | Doc) => string;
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
      {secrets.map(({ items, ctx, onMore }) =>
        items.map((item) => <TrashedCard key={item.id} item={item} ctx={ctx} onMore={onMore} />),
      )}
    </div>
  );
}
