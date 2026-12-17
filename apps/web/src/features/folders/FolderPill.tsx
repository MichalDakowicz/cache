import type { Folder } from '@cache/core';

interface Props {
  folder: Folder;
  count: number;
  /** The one pill the row's Tab stop is on. */
  stop: boolean;
  onOpen: (id: string) => void;
  onFocus: (id: string) => void;
}

/** A folder of the open level: its name and what is in it, all levels below included. */
export function FolderPill({ folder, count, stop, onOpen, onFocus }: Props) {
  return (
    <button
      type="button"
      className="fold"
      tabIndex={stop ? 0 : -1}
      title={folder.name || undefined}
      aria-label={folder.name === '' ? 'Folder' : undefined}
      data-ctx="fold"
      data-fold-id={folder.id}
      data-drop={`folder:${folder.id}`}
      onClick={() => onOpen(folder.id)}
      onFocus={() => onFocus(folder.id)}
    >
      <span className="n">{folder.name}</span>
      <span className="s">{count}</span>
    </button>
  );
}
