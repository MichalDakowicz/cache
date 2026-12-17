import type { Base, LocalWrites } from '../sync/localWrites';
import { reminderChange } from './reminderChange';

/**
 * The one way a note's text is saved: written to this device's queue, which sends it to the server
 * when it can; the promise resolves once it is durable. One at a time, in order, so the reminder is
 * judged against the text the previous save left. A "remind me" line sets or clears the reminder.
 * `base` is the version the editor was given; a save with no editor (a card) leaves it out and
 * builds on the row as it is. A `change` instead of a text is a late edit (an image's line): it is
 * applied to the row as it is when its turn comes and judged against that version, so nothing saved
 * since is written over; a row that is gone or left unchanged writes nothing.
 */
export function createSaveNoteBody({
  readRow,
  updateRow,
}: Pick<LocalWrites, 'readRow' | 'updateRow'>) {
  let chain: Promise<unknown> = Promise.resolve();
  return function saveNoteBody(
    id: string,
    text: string | ((now: string) => string),
    base?: Base | null,
  ): Promise<void> {
    const done = chain.then(async () => {
      const row = await readRow('notes', id);
      const before = typeof row?.body === 'string' ? row.body : '';
      if (typeof text === 'function' && typeof row?.body !== 'string') return;
      const body = typeof text === 'function' ? text(before) : text;
      if (typeof text === 'function' && body === before) return;
      const remindAt = reminderChange(before, body);
      await updateRow(
        'notes',
        id,
        { body, ...(remindAt !== undefined ? { remind_at: remindAt } : {}) },
        base === undefined || typeof text === 'function' ? row?.base : base,
      );
    });
    chain = done.catch(() => undefined);
    return done;
  };
}
