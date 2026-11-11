import type { QueuedOp } from './types';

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

/**
 * Folds a new op into the queue so a burst of saves is one request. An op that is being pushed
 * right now, or is parked, is never modified: the new op is appended behind it instead.
 */
export function coalesce(queue: QueuedOp[], op: NewOp, busySeq?: number): CoalescePlan {
  const same = queue.filter((q) => q.table === op.table && q.id === op.id);
  const last = same[same.length - 1];

  if (op.kind === 'update' && last && isReady(last, busySeq)) {
    if (last.kind === 'create') {
      const replace = { ...last, patch: { ...last.patch, ...op.patch } };
      return { remove: [], replace, append: null };
    }
    if (last.kind === 'update') {
      const takeBase = last.baseBody === null && op.baseBody !== null;
      const replace: QueuedOp = {
        ...last,
        patch: { ...last.patch, ...op.patch },
        baseBody: takeBase ? op.baseBody : last.baseBody,
        at: op.at,
      };
      return { remove: [], replace, append: null };
    }
  }

  if (op.kind === 'delete') {
    const ready = same.filter((q) => isReady(q, busySeq));
    const cancelsCreate = ready.some((q) => q.kind === 'create');
    return { remove: ready.map((q) => q.seq), replace: null, append: cancelsCreate ? null : op };
  }

  return { remove: [], replace: null, append: op };
}
