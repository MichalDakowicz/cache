import { ageLabel, attachLabel, cardPics, reminderLabel, type Note } from '@cache/core';

/**
 * The meta line of a card as the web writes it: "2 of 4", "#matro", the reminder or the age, then
 * "2 attachments".
 */
export function cardMeta(note: Note, now: number = Date.now()): string[] {
  const attachments = cardPics(note.body).attachCount;
  const done = note.checklist.filter((i) => i.checked).length;
  const items = [
    ...(note.checklist.length ? [`${done} of ${note.checklist.length}`] : []),
    ...note.tags.map((t) => `#${t}`),
    note.remindAt ? reminderLabel(note.remindAt, new Date(now)) : ageLabel(note.updatedAt, now),
    ...(attachments ? [attachLabel(attachments)] : []),
  ];
  return items.map((text, i) => (i > 0 && !text.startsWith('Reminder') ? `· ${text}` : text));
}

/** The pictures on top of a card: the headers, two at most (the last says how many more), else the first in the text. */
export function cardPicList(
  pics: string[],
  firstTextPic: string | null,
): { id: string; more: number }[] {
  const shown = pics.length ? pics.slice(0, 2) : firstTextPic ? [firstTextPic] : [];
  return shown.map((id, i) => ({ id, more: i === 1 ? Math.max(0, pics.length - 2) : 0 }));
}
