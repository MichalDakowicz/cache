import type { LocalWrites } from '../sync/localWrites';
import type { ContentTable } from '../sync/types';
import { afterMove } from './afterMove';

type Toast = (text: string, options?: { undo?: () => void }) => void;

/**
 * Flips "Keep out of AI" like a pin: a write to this device's queue, last write wins. Turning it on
 * says so with an Undo; turning it off just says AI can read it again. `run` shows a failed save.
 */
export function createKeepOutToggle(deps: { updateRow: LocalWrites['updateRow']; toast: Toast }) {
  return function toggleKeepOut(
    table: ContentTable,
    id: string,
    kept: boolean,
    run: (work: Promise<unknown>) => void,
  ): void {
    const set = (aiExcluded: boolean) => deps.updateRow(table, id, { ai_excluded: aiExcluded });
    const flipped = set(!kept);
    run(flipped);
    if (kept) {
      deps.toast('AI can read it again');
      return;
    }
    deps.toast('Kept out of AI', { undo: () => run(afterMove(flipped, () => set(false))) });
  };
}

/**
 * Hands a saved row to the embed queue unless it is kept out of AI. A row that cannot be read is
 * handed on: the server refuses a kept-out row itself.
 */
export function unlessKeptOut(
  read: (table: ContentTable, id: string) => Promise<Record<string, unknown> | null>,
  next: (table: ContentTable, id: string) => void,
): (table: ContentTable, id: string) => void {
  return (table, id) => {
    void read(table, id)
      .catch(() => null)
      .then((row) => {
        if (row?.ai_excluded !== true) next(table, id);
      });
  };
}
