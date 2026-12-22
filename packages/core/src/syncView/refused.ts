import type { RowRef, SyncTable } from '../sync/types';

export const REFUSED_LABEL = "Couldn't save";
/** A refused edit where there is room for what to do about it. */
export const REFUSED_COPY = "Couldn't save. Copy your text.";

const keyOf = (table: SyncTable, id: string): string => `${table}:${id}`;

/** The rows whose edits the server refused, as a lookup for views and menus. */
export const refusedKeys = (refs: readonly RowRef[]): ReadonlySet<string> =>
  new Set(refs.map((r) => keyOf(r.table, r.id)));

export const isRefused = (
  keys: ReadonlySet<string>,
  table: SyncTable,
  id: string | null,
): boolean => id !== null && keys.has(keyOf(table, id));

export const UPDATED_ELSEWHERE_LABEL = 'Updated on another device';

/**
 * What a note's foot or a doc's top line says about when it was saved: a refused edit first, then
 * a change from another device that typing here has not taken in yet.
 */
export const savedLabel = (refused: boolean, edited: string, elsewhere = false): string =>
  refused ? REFUSED_LABEL : elsewhere ? UPDATED_ELSEWHERE_LABEL : edited;
