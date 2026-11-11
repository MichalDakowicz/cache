import type { QueuedOp } from '@cache/core';

/** Ops the server refused for good that have not been announced yet; marks them as announced. */
export function newlyRefused(queue: QueuedOp[], seen: Set<number>): QueuedOp[] {
  const fresh = queue.filter((op) => op.state === 'parked-failed' && !seen.has(op.seq));
  for (const op of fresh) seen.add(op.seq);
  return fresh;
}
