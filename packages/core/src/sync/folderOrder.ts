import { changesHierarchy } from './placementOps';
import type { QueuedOp, ServerRow } from './types';

/** Hold related hierarchy writes behind an earlier one that cannot go out this round. */
export function folderOrder(snapshot: ServerRow[]): (op: QueuedOp, ready: boolean) => boolean {
  const folders = new Map(snapshot.map((row) => [row.id, row]));
  const held = new Set<string>();
  const ancestors = new Set<string>();
  const workspaces = new Set<string>();

  function* lineage(id: unknown): Iterable<string> {
    for (let depth = 0; typeof id === 'string' && depth <= folders.size; depth++) {
      yield id;
      id = folders.get(id)?.parent_id;
    }
  }

  const belowHeld = (id: unknown) => {
    for (const ancestor of lineage(id)) if (held.has(ancestor)) return true;
    return false;
  };

  return (op, ready) => {
    if (op.table === 'workspaces' && !ready && changesHierarchy(op)) workspaces.add(op.id);
    if (op.table !== 'folders') return ready;

    const parent = op.patch.parent_id;
    const targetWorkspace = typeof parent === 'string' ? folders.get(parent)?.workspace_id : null;
    const workspaceHeld =
      workspaces.size > 0 &&
      [op.patch.workspace_id, folders.get(op.id)?.workspace_id, targetWorkspace].some(
        (id) => typeof id === 'string' && workspaces.has(id),
      );
    if (!changesHierarchy(op)) return ready && !workspaceHeld;

    // A create can supply a place an earlier queued write is waiting for. Its own parent still
    // has to be ready, since an earlier delete may change where the new folder lands.
    const folderHeld =
      held.size > 0 &&
      (belowHeld(parent) || (op.kind !== 'create' && (ancestors.has(op.id) || belowHeld(op.id))));
    if (ready && !workspaceHeld && !folderHeld) return true;

    // Include both ends of a held move. A later delete of its destination, for example, acts on
    // what that move will put there even though it is still somewhere else in the snapshot.
    held.add(op.id);
    for (const ancestor of lineage(op.id)) ancestors.add(ancestor);
    for (const ancestor of lineage(parent)) ancestors.add(ancestor);
    return false;
  };
}
