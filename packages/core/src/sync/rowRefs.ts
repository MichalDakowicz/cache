import type { QueuedOp, RowRef } from './types';

/** The rows that have a queued op passing `keep`, once each, in queue order. */
export function rowRefs(queue: QueuedOp[], keep: (op: QueuedOp) => boolean): RowRef[] {
  const seen = new Set<string>();
  const refs: RowRef[] = [];
  for (const op of queue) {
    const key = `${op.table}:${op.id}`;
    if (!keep(op) || seen.has(key)) continue;
    seen.add(key);
    refs.push({ table: op.table, id: op.id });
  }
  return refs;
}
