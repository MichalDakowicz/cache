import { ageLabel, editedShort, reminderLabel, type Doc, type Note } from '@cache/core';

/**
 * The meta line of a card as the web writes it: "2 of 4", "#matro", then the reminder or the age.
 */
export function cardMeta(note: Note, now: number = Date.now()): string[] {
  const done = note.checklist.filter((i) => i.checked).length;
  const items = [
    ...(note.checklist.length ? [`${done} of ${note.checklist.length}`] : []),
    ...note.tags.map((t) => `#${t}`),
    note.remindAt ? reminderLabel(note.remindAt, new Date(now)) : ageLabel(note.updatedAt, now),
  ];
  return items.map((text, i) => (i > 0 && !text.startsWith('Reminder') ? `· ${text}` : text));
}

/** The meta line of a doc card: `#homelab · edited 3d ago`. */
export function docMeta(doc: Pick<Doc, 'tags' | 'updatedAt'>, now: number = Date.now()): string[] {
  const items = [...doc.tags.map((t) => `#${t}`), editedShort(doc.updatedAt, now)];
  return items.map((text, i) => (i > 0 ? `· ${text}` : text));
}
