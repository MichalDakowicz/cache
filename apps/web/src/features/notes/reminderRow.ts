import { bodyBlocks } from '@cache/core';

export const REMIND_PREFIX = 'remind me ';

/**
 * Puts a `remind me ` line at the end, ready for the time in plain words.
 * A trailing empty line is reused instead of leaving a gap.
 */
export function appendReminder(rows: bodyBlocks.Row[], newId: bodyBlocks.NewId): bodyBlocks.Edit {
  const last = rows[rows.length - 1];
  if (last && !last.text.trim() && !last.check && !last.bullet && !last.ordered) {
    const text = REMIND_PREFIX;
    return {
      rows: rows.map((r) => (r === last ? { ...r, text } : r)),
      focus: { id: last.id, offset: text.length },
    };
  }
  const row: bodyBlocks.Row = {
    id: newId(),
    check: false,
    bullet: false,
    ordered: null,
    done: false,
    level: 0,
    text: REMIND_PREFIX,
  };
  return { rows: [...rows, row], focus: { id: row.id, offset: REMIND_PREFIX.length } };
}
