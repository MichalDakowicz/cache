import { reminderChange } from './reminderChange';
import { readRow, updateRow } from '../sync/writes';

let chain: Promise<unknown> = Promise.resolve();

/**
 * Writes a note's text to this device's queue, which sends it to the server when it can; the
 * promise resolves once it is durable. One at a time, in order, so the reminder is judged against
 * the text the previous save left. A "remind me" line sets or clears the reminder.
 */
export function saveNoteBody(id: string, body: string): Promise<void> {
  const done = chain.then(async () => {
    const row = await readRow('notes', id);
    const before = typeof row?.body === 'string' ? row.body : '';
    const remindAt = reminderChange(before, body);
    await updateRow('notes', id, {
      body,
      ...(remindAt !== undefined ? { remind_at: remindAt } : {}),
    });
  });
  chain = done.catch(() => undefined);
  return done;
}
