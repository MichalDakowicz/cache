import {
  folderOf,
  movedText,
  workspaceOf,
  type ContentTable,
  type Folder,
  type InFolder,
  type Target,
  type Workspace,
} from '@cache/core';

export interface MoveDeps {
  work: { moveItem(table: ContentTable, id: string, to: Target): Promise<void> };
  /** Where the item is now, from this phone's copy; null when it is gone. */
  spotNow: (table: ContentTable, id: string) => Promise<Target | null>;
  toast: (text: string, options?: { undo?: () => void }) => void;
  fail: (error: unknown) => void;
}

/** The place an item is shown in: its folder, else the top of its workspace; null while unknown. */
export function spotOf(item: InFolder, all: Workspace[], folders: Folder[]): Target | null {
  const workspace = workspaceOf({ workspace_id: item.workspaceId }, all);
  if (workspace === null) return null;
  const level = folderOf(item, folders);
  return typeof level === 'string' ? { folder: level } : { workspace };
}

export const sameSpot = (a: Target, b: Target): boolean =>
  'folder' in a
    ? 'folder' in b && a.folder === b.folder
    : 'workspace' in b && a.workspace === b.workspace;

/**
 * Moves an item and says so with an Undo that moves it back to `from` (where it was). No Undo
 * while that is not known (Main not on this phone yet) or is where it already went. Undo does
 * nothing once the item has left the place it was moved to (moved again, or gone).
 */
export async function moveWithUndo(
  { work, spotNow, toast, fail }: MoveDeps,
  table: ContentTable,
  id: string,
  to: Target,
  name: string,
  from: Target | null,
): Promise<void> {
  try {
    await work.moveItem(table, id, to);
  } catch (e) {
    return fail(e);
  }
  toast(
    movedText(name),
    from === null || sameSpot(from, to)
      ? {}
      : {
          undo: () =>
            void spotNow(table, id)
              .then((now) =>
                now !== null && sameSpot(now, to) ? work.moveItem(table, id, from) : undefined,
              )
              .catch(fail),
        },
  );
}
