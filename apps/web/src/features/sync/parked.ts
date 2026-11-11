import type { QueuedOp } from '@cache/core';

/** Only a refused text write is worth a toast: a lost pin or tint is not "your text". */
const carriesText = (op: QueuedOp): boolean => op.kind === 'create' || 'body' in op.patch;

/** Text ops the server refused for good that have not been announced yet; marks every refusal as seen. */
export function newlyRefused(queue: QueuedOp[], seen: Set<number>): QueuedOp[] {
  const fresh = queue.filter((op) => op.state === 'parked-failed' && !seen.has(op.seq));
  for (const op of fresh) seen.add(op.seq);
  return fresh.filter(carriesText);
}
