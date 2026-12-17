import { type NoteFilter } from '@cache/core';
import { FolderCrumbs } from '../folders/FolderCrumbs';
import { WorkspaceSwitcher } from '../workspaces/WorkspaceSwitcher';
import type { CurrentWorkspace } from '../workspaces/useCurrentWorkspace';
import { NoteIcon } from './noteIcons';

export type Layout = 'grid' | 'list';

interface Props {
  workspace: CurrentWorkspace;
  filter: NoteFilter;
  tags: string[];
  layout: Layout;
  onFilter: (filter: NoteFilter) => void;
  onLayout: (layout: Layout) => void;
}

export function Filters({ workspace, filter, tags, layout, onFilter, onLayout }: Props) {
  return (
    <div className="filters" role="toolbar" aria-label="Workspace and tags">
      <FolderCrumbs {...workspace} />
      <WorkspaceSwitcher {...workspace} />
      {tags.length > 0 && <span className="sep" />}
      {tags.map((tag) => (
        <button
          key={tag}
          className="filter"
          aria-pressed={filter.tag === tag}
          onClick={() => onFilter({ kind: 'all', tag: filter.tag === tag ? null : tag })}
        >
          #{tag}
        </button>
      ))}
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
