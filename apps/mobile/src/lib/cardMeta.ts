import { ageLabel, reminderLabel, type Note } from '@cache/core';
import { CONFLICT_LINE } from './syncText';

/**
 * The meta line of a card as the web writes it: "2 of 4", "#matro", then the reminder or the age.
 * A note waiting for a choice between two versions says so in place of the reminder or age.
 */
export function cardMeta(note: Note, now: number = Date.now(), conflicted = false): string[] {
  const done = note.checklist.filter((i) => i.checked).length;
  const items = [
    ...(note.checklist.length ? [`${done} of ${note.checklist.length}`] : []),
    ...note.tags.map((t) => `#${t}`),
    conflicted
      ? CONFLICT_LINE
      : note.remindAt
        ? reminderLabel(note.remindAt, new Date(now))
        : ageLabel(note.updatedAt, now),
  ];
  return items.map((text, i) => (i > 0 && !text.startsWith('Reminder') ? `· ${text}` : text));
}
