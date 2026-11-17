import { reminderFromBody, reminderLine } from '../notes/remind';

/**
 * What a save does to the note's reminder: a time to set, null to clear it, or undefined to leave
 * it alone. Only a new or changed "remind me …" line sets it, so an ordinary save does not push
 * a reminder back; taking the line out clears it.
 */
export function reminderChange(
  before: string,
  body: string,
  now?: Date,
): string | null | undefined {
  const line = reminderLine(body);
  const was = reminderLine(before);
  if (!line) return was ? null : undefined;
  if (line === was) return undefined;
  return reminderFromBody(body, now) ?? undefined;
}
