import { changesHierarchy } from './placementOps';
import type { QueuedOp, ServerRow } from './types';

/** Hold related hierarchy writes behind an earlier one that cannot go out this round. */
export function folderOrder(snapshot: ServerRow[]): (op: QueuedOp, ready: boolean) => boolean {
  const parents = new Map(snapshot.map((row) => [row.id, row.parent_id]));
  const held = new Set<string>();
  const ancestors = new Set<string>();

  function* lineage(id: unknown): Iterable<string> {
    for (let depth = 0; typeof id === 'string' && depth <= parents.size; depth++) {
      yield id;
      id = parents.get(id);
    }
  }

  const belowHeld = (id: unknown) => {
    for (const ancestor of lineage(id)) if (held.has(ancestor)) return true;
    return false;
  };

  return (op, ready) => {
    if (op.table !== 'folders' || !changesHierarchy(op)) return ready;
    const parent = op.patch.parent_id;
    if (
      ready &&
      (held.size === 0 || (!ancestors.has(op.id) && !belowHeld(op.id) && !belowHeld(parent)))
    ) {
      return true;
    }

    // Include both ends of a held move. A later delete of its destination, for example, acts on
    // what that move will put there even though it is still somewhere else in the snapshot.
    held.add(op.id);
    for (const ancestor of lineage(op.id)) ancestors.add(ancestor);
    for (const ancestor of lineage(parent)) ancestors.add(ancestor);
    return false;
  };
}
