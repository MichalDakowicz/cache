import '../../styles.folders.css';
import { childrenOf, folderTreeCounts } from '@cache/core';
import { useMemo } from 'react';
import type { CurrentWorkspace } from '../workspaces/useCurrentWorkspace';
import { FolderPill } from './FolderPill';
import { useFolderRow } from './useFolderRow';

type Props = Pick<CurrentWorkspace, 'current' | 'folder' | 'folders' | 'openFolder'> & {
  /** The notes and docs the screen has already read; the pills count from them. */
  rows: Record<string, unknown>[];
};

/** The subfolders of the open level as pills above the grid; nothing is drawn while there are none. */
export function FolderRow({ current, folder, folders, openFolder, rows }: Props) {
  const level = useMemo(
    () => (current === null ? [] : childrenOf(folders, current, folder)),
    [current, folder, folders],
  );
  const counts = useMemo(() => folderTreeCounts(rows, folders), [rows, folders]);
  const { row, stop, setStop, more, measure, onKeyDown } = useFolderRow(level);
  if (level.length === 0) return null;
  return (
    <div
      ref={row}
      className={`fold-row${more ? ' over' : ''}`}
      role="toolbar"
      aria-label="Folders"
      onKeyDown={onKeyDown}
      onScroll={measure}
    >
      {level.map((f) => (
        <FolderPill
          key={f.id}
          folder={f}
          count={counts.get(f.id) ?? 0}
          stop={f.id === stop}
          onOpen={openFolder}
          onFocus={setStop}
        />
      ))}
    </div>
  );
}
