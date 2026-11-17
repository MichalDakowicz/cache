import { reminderChange } from '../../lib/reminderChange';
import { readRow, updateRow, type Base } from '../sync/writes';

let chain: Promise<unknown> = Promise.resolve();

/**
 * Writes a note's text to this phone's queue, which sends it to the server when it can; the
 * promise resolves once it is durable. One at a time, in order, so the reminder is judged against
 * the text the previous save left. A "remind me" line sets or clears the reminder. `base` is the
 * version the editor was given; a save with no editor leaves it out and builds on the row as it is.
 */
export function saveNoteBody(id: string, body: string, base?: Base | null): Promise<void> {
  const done = chain.then(async () => {
    const row = await readRow('notes', id);
    const before = typeof row?.body === 'string' ? row.body : '';
    const remindAt = reminderChange(before, body);
    await updateRow(
      'notes',
      id,
      { body, ...(remindAt !== undefined ? { remind_at: remindAt } : {}) },
      base === undefined ? row?.base : base,
    );
  });
  chain = done.catch(() => undefined);
  return done;
}
