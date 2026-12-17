import { changesHierarchy, writesPlacement } from './placementOps';
import { isContentTable, type QueuedOp } from './types';

export type NewOp = Omit<QueuedOp, 'seq'>;

/** What a store must do to the queue to accept one more op. */
export interface CoalescePlan {
  remove: number[];
  /** An existing op that absorbed the new one. */
  replace: QueuedOp | null;
  /** The op to append as a new entry; null when it was absorbed or cancelled out. */
  append: NewOp | null;
}

const isReady = (op: QueuedOp, busySeq: number | undefined): boolean =>
  !op.state && op.seq !== busySeq;

const FLAGS = ['ai_excluded', 'workspace_id', 'folder_id'];

/**
 * The keep-out switch and the move to another workspace or folder travel alone: folded into a text op they
 * would wait behind that op's conflict, and a text op folded into them would carry them through
 * the text merge.
 */
export const isFlagOnly = (patch: Record<string, unknown>): boolean => {
  const keys = Object.keys(patch);
  return keys.length > 0 && keys.every((k) => FLAGS.includes(k));
};

/**
 * Only a folder's rename folds. A delete, a restore or a re-parent keeps its place in the queue:
 * folded into a create it would run before the folders and notes made after that create (the
 * server's delete trigger never fires for an insert, and creates would wait on each other), and
 * folded into an earlier edit it would be sent in a different order than it was made.
 */
const foldable = (last: QueuedOp, op: NewOp): boolean =>
  op.table !== 'folders' ||
  (Object.keys(op.patch).every((k) => k === 'name') &&
    (last.kind === 'create' || Object.keys(last.patch).every((k) => k === 'name')));

/** Another tab's op is never folded into: its typing is its own, and the queue is shared. */
const isMine = (op: QueuedOp, mine: NewOp): boolean => op.origin === mine.origin;

/** Cascades preserve placement order across the whole pending queue, which shrinks as writes land. */
function crossesCascade(queue: QueuedOp[], last: QueuedOp, op: NewOp): boolean {
  if (isContentTable(op.table) && writesPlacement(op.patch)) {
    return queue.some((q) => q.seq > last.seq && changesHierarchy(q) && q.kind !== 'create');
  }
  // An empty workspace can still be created already deleted. With intervening placements its
  // delete must run after them, so the server can apply the cascade.
  return (
    op.table === 'workspaces' &&
    'deleted_at' in op.patch &&
    queue.some(
      (q) =>
        q.seq > last.seq &&
        (changesHierarchy(q) || (isContentTable(q.table) && writesPlacement(q.patch))),
    )
  );
}

/**
 * Folds a new op into the queue so a burst of saves is one request. An op that is being pushed
 * right now, or is parked, is never modified: the new op is appended behind it instead. A create
 * that was already sent may have reached the server, so it is neither folded into nor cancelled.
 */
export function coalesce(queue: QueuedOp[], op: NewOp, busySeq?: number): CoalescePlan {
  const same = queue.filter((q) => q.table === op.table && q.id === op.id);
  const last = same[same.length - 1];

  if (
    op.kind === 'update' &&
    last &&
    isReady(last, busySeq) &&
    isMine(last, op) &&
    foldable(last, op) &&
    !crossesCascade(queue, last, op)
  ) {
    if (last.kind === 'create' && !last.sent) {
      const patch = { ...last.patch, ...op.patch };
      // an imported note keeps its past edit date until its text is edited; then the server stamps it
      if ('body' in op.patch) delete patch.updated_at;
      const replace: QueuedOp = { ...last, patch };
      // an import keeps its created_at in the patch, so its local edit time is the edit's
      if ('body' in op.patch && 'created_at' in last.patch) replace.at = op.at;
      if (op.madeOffline) replace.madeOffline = true;
      return { remove: [], replace, append: null };
    }
    // a workspace or folder delete or restore acts on the notes and docs as the ops before it left them
    const keepsPlace = 'deleted_at' in op.patch;
    if (last.kind === 'update' && !keepsPlace && isFlagOnly(last.patch) === isFlagOnly(op.patch)) {
      const takeBase = last.baseBody === null && op.baseBody !== null;
      const replace: QueuedOp = {
        ...last,
        patch: { ...last.patch, ...op.patch },
        // the stamp and the text it belongs to travel together
        baseUpdatedAt: takeBase ? op.baseUpdatedAt : last.baseUpdatedAt,
        baseBody: takeBase ? op.baseBody : last.baseBody,
        at: op.at,
      };
      if (last.madeOffline || op.madeOffline) replace.madeOffline = true;
      return { remove: [], replace, append: null };
    }
  }

  if (op.kind === 'delete') {
    const ready = same.filter((q) => isReady(q, busySeq) && !(q.kind === 'create' && q.sent));
    const cancelsCreate = ready.some((q) => q.kind === 'create');
    return { remove: ready.map((q) => q.seq), replace: null, append: cancelsCreate ? null : op };
  }

  return { remove: [], replace: null, append: op };
}
