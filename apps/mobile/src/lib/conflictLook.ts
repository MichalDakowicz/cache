import type { Cell } from '@cache/core';

export interface RowLook {
  /** The tint behind the row: a line this phone changed, a line the other device changed. */
  tint: 'warn' | 'good' | null;
  /** Shown struck: a ticked checklist line, or a changed line taken out of the result. */
  struck: boolean;
  /** Faint text: a ticked item or a line taken out. */
  faint: boolean;
  /** The tick of a changed line that is in the result. */
  picked: boolean;
}

/**
 * How a row of the stacked conflict view looks (board 18): unchanged lines are plain; a changed
 * line is tinted warn on this phone's side and good on the other's, with a tick while it is in the
 * result; taking it out drops the tint and the tick and strikes it faintly.
 */
export function rowLook(cell: Cell, off: boolean): RowLook {
  const changed = cell.pick !== null;
  if (changed && off) return { tint: null, struck: true, faint: true, picked: false };
  return {
    tint: cell.kind === 'del' ? 'warn' : cell.kind === 'add' ? 'good' : null,
    struck: cell.done,
    faint: cell.done,
    picked: changed,
  };
}
