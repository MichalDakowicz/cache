import type { QueuedOp } from '../sync/types';

/** Only a refused text write is worth a toast: a lost pin or tint is not "your text". */
const carriesText = (op: QueuedOp): boolean => op.kind === 'create' || 'body' in op.patch;

/**
 * Text ops the server refused for good that have not been announced yet; marks every refusal as
 * seen. An op that is no longer refused (Try again made it ready) is forgotten, so being refused
 * again is announced again.
 */
export function newlyRefused(queue: QueuedOp[], seen: Set<number>): QueuedOp[] {
  const refused = queue.filter((op) => op.state === 'parked-failed');
  const now = new Set(refused.map((op) => op.seq));
  for (const seq of seen) if (!now.has(seq)) seen.delete(seq);
  const fresh = refused.filter((op) => !seen.has(op.seq));
  for (const op of fresh) seen.add(op.seq);
  return fresh.filter(carriesText);
}
