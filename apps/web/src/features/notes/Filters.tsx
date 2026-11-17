import { type KindFilter, type NoteFilter } from '@cache/core';
import { NoteIcon } from './noteIcons';

export type Layout = 'grid' | 'list';

const KINDS: [KindFilter, string][] = [
  ['all', 'All'],
  ['lists', 'Lists'],
  ['docs', 'Docs'],
  ['links', 'Links'],
  ['week', 'This week'],
];

interface Props {
  filter: NoteFilter;
  tags: string[];
  layout: Layout;
  onFilter: (filter: NoteFilter) => void;
  onLayout: (layout: Layout) => void;
}

export function Filters({ filter, tags, layout, onFilter, onLayout }: Props) {
  const chip = (label: string, pressed: boolean, onClick: () => void) => (
    <button key={label} className="filter" aria-pressed={pressed} onClick={onClick}>
      {label}
    </button>
  );
  return (
    <div className="filters" role="toolbar" aria-label="Filters">
      {KINDS.map(([kind, label]) =>
        chip(label, filter.kind === kind && !filter.tag, () => onFilter({ kind, tag: null })),
      )}
      {tags.length > 0 && <span className="sep" />}
      {tags.map((tag) =>
        chip(`#${tag}`, filter.tag === tag, () =>
          onFilter({ kind: 'all', tag: filter.tag === tag ? null : tag }),
        ),
      )}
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
