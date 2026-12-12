import { movedText, type ContentTable, type Workspace, type WorkspaceWork } from '@cache/core';

export interface MoveDeps {
  work: Pick<WorkspaceWork, 'move'>;
  /** The workspace the item is in now, from this phone's copy; null when it is gone. */
  placeNow: (table: ContentTable, id: string) => Promise<string | null>;
  toast: (text: string, options?: { undo?: () => void }) => void;
  fail: (error: unknown) => void;
}

/**
 * Moves an item and says so with an Undo that moves it back to `from` (the workspace it was in).
 * No Undo while that is not known (Main not on this phone yet) or is where it already went. Undo
 * does nothing once the item has left the place it was moved to (moved again, or gone).
 */
export async function moveWithUndo(
  { work, placeNow, toast, fail }: MoveDeps,
  table: ContentTable,
  id: string,
  to: Workspace,
  from: string | null,
): Promise<void> {
  try {
    await work.move(table, id, to.id);
  } catch (e) {
    return fail(e);
  }
  toast(
    movedText(to.name),
    from === null || from === to.id
      ? {}
      : {
          undo: () =>
            void placeNow(table, id)
              .then((now) => (now === to.id ? work.move(table, id, from) : undefined))
              .catch(fail),
        },
  );
}
