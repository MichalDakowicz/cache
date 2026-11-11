import type { Draft } from '../docs/draft';
import type { Base } from '../sync/writes';

/**
 * The version an editor's text is built on, decided once when it mounts. Text that is already
 * pending (typed earlier, here or before a reload) keeps the base it was typed on; only a saver with
 * nothing pending takes the row the editor just opened. A base never changes while text is pending.
 */
export function startBase(
  held: { base: Base | null; pending: boolean } | null,
  draft: Draft | null,
  opened: Base | null,
): Base | null {
  if (held) return held.pending ? held.base : opened;
  return draft ? draft.base : opened;
}
