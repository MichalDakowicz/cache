import type { NotesView } from '@cache/core';
import type { KindFilter, NoteFilter } from './noteFilters';
import { NoteIcon } from './noteIcons';

export type Layout = 'grid' | 'list';

const KINDS: [KindFilter, string][] = [
  ['all', 'All'],
  ['lists', 'Lists'],
  ['links', 'Links'],
  ['week', 'This week'],
];

interface Props {
  view: NotesView;
  filter: NoteFilter;
  tags: string[];
  layout: Layout;
  onView: (view: NotesView) => void;
  onFilter: (filter: NoteFilter) => void;
  onLayout: (layout: Layout) => void;
}

export function Filters({ view, filter, tags, layout, onView, onFilter, onLayout }: Props) {
  const inNotes = view === 'notes';
  const chip = (label: string, pressed: boolean, onClick: () => void) => (
    <button key={label} className="filter" aria-pressed={pressed} onClick={onClick}>
      {label}
    </button>
  );
  return (
    <div className="filters" role="toolbar" aria-label="Filters">
      {KINDS.map(([kind, label]) =>
        chip(label, inNotes && filter.kind === kind && !filter.tag, () => {
          onView('notes');
          onFilter({ kind, tag: null });
        }),
      )}
      {tags.length > 0 && <span className="sep" />}
      {tags.map((tag) =>
        chip(`#${tag}`, inNotes && filter.tag === tag, () => {
          onView('notes');
          onFilter({ kind: 'all', tag: filter.tag === tag ? null : tag });
        }),
      )}
      <span className="sep" />
      {chip('Archive', view === 'archive', () => onView(view === 'archive' ? 'notes' : 'archive'))}
      {chip('Trash', view === 'trash', () => onView(view === 'trash' ? 'notes' : 'trash'))}
      <span className="grow" />
      <button
        className="icon-btn sm"
        title="Grid"
        aria-pressed={layout === 'grid'}
        onClick={() => onLayout('grid')}
      >
        <NoteIcon name="grid" />
      </button>
      <button
        className="icon-btn sm"
        title="List"
        aria-pressed={layout === 'list'}
        onClick={() => onLayout('list')}
      >
        <NoteIcon name="rows" />
      </button>
    </div>
  );
}
