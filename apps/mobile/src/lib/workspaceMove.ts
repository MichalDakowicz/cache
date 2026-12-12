import { movedText, type ContentTable, type Workspace, type WorkspaceWork } from '@cache/core';

export interface MoveDeps {
  work: Pick<WorkspaceWork, 'move'>;
  toast: (text: string, options?: { undo?: () => void }) => void;
  fail: (error: unknown) => void;
}

/**
 * Moves an item and says so with an Undo that moves it back to `from` (the workspace it was in).
 * No Undo while that is not known (Main not on this phone yet) or is where it already went.
 */
export async function moveWithUndo(
  { work, toast, fail }: MoveDeps,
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
      : { undo: () => void work.move(table, id, from).catch(fail) },
  );
}
