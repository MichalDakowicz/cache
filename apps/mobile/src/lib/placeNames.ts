import { nameOfPlace, type Placed, type Workspace } from '@cache/core';

/**
 * The faint workspace name on a card in Archive or Trash, or after a search hit's age: only while
 * more than one workspace exists, and nothing for an unnamed workspace.
 */
export const placeLabel = (item: Placed, all: Workspace[], live: Workspace[]): string =>
  live.length > 1 ? nameOfPlace(item, all) : '';

/** A search hint with the workspace after it: `#homelab · Main`. */
export const withPlace = (hint: string, place: string): string =>
  place ? `${hint} · ${place}` : hint;
