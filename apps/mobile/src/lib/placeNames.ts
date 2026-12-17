import {
  placeLabel as pathLabel,
  type Folder,
  type InFolder,
  type Placed,
  type Workspace,
} from '@cache/core';

type Item = Placed & InFolder & { trashedAt?: string | null | undefined };

/**
 * The faint place on a card in Archive or Trash: the workspace while more than one exists, and
 * "School › Maths" for one in a folder, whatever the number of workspaces. Nothing for an unnamed
 * workspace.
 */
export const placeLabel = (
  item: Item,
  all: Workspace[],
  live: Workspace[],
  folders: Folder[],
): string =>
  live.length > 1 || typeof item.folderId === 'string' ? pathLabel(item, all, folders) : '';

/** A search hint with the workspace after it: `#homelab · Main`. */
export const withPlace = (hint: string, place: string): string =>
  place ? `${hint} · ${place}` : hint;
