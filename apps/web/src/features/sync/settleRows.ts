import { settleRow, type Workspace } from '@cache/core';

/**
 * Rows as they will be once every deleted workspace has done what it was asked: its items in Main,
 * or in the trash. Read before rows are sorted into the grid, Archive, Trash or the local word
 * index, so they all agree while the server is still catching up.
 */
export function settleRows<T extends Record<string, unknown>>(
  rows: T[],
  workspaces: Workspace[],
): T[] {
  return workspaces.some((w) => w.deletedAt !== null)
    ? rows.map((r) => settleRow(r, workspaces))
    : rows;
}
