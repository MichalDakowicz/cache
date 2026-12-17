import type { LocalStore } from './localStore';
import { isContentTable, type PlaceTable, type QueuedOp } from './types';

/**
 * A workspace or folder the server refused to make never exists. What was queued into a workspace
 * goes to Main instead (null when Main is not here yet, which the server reads as Main); what was
 * queued into a folder, or under it, goes to the top of its workspace. A refusal they got because
 * the place was missing is lifted, so they are sent again.
 */
export async function rehome(
  store: LocalStore,
  table: PlaceTable,
  refused: string,
  /** The refused create: dropped in the same step, so a crash never leaves the queue pointing at it. */
  removeSeq: number,
): Promise<void> {
  const main =
    table === 'workspaces'
      ? ((await store.getRows('workspaces')).find((w) => w.is_main === true)?.id ?? null)
      : null;
  const moved = (q: QueuedOp): Record<string, unknown> | null => {
    if (table === 'workspaces') {
      return q.table !== 'workspaces' && q.patch.workspace_id === refused
        ? { workspace_id: main }
        : null;
    }
    if (q.table === 'folders') return q.patch.parent_id === refused ? { parent_id: null } : null;
    return isContentTable(q.table) && q.patch.folder_id === refused ? { folder_id: null } : null;
  };
  await store.mutateQueue((queue) => ({
    remove: [removeSeq],
    put: queue.flatMap((q) => {
      const change = moved(q);
      if (!change) return [];
      const { state, ...rest } = q;
      return [
        {
          ...rest,
          ...(state === 'parked-conflict' && { state }),
          patch: { ...q.patch, ...change },
        },
      ];
    }),
  }));
}
