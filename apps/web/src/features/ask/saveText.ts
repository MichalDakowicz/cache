import { turnToMarkdown, type SaveChoice, type Turn } from '@cache/core';
import { joinNote } from '../notes/noteText';

export interface SaveTexts {
  note: string;
  doc: string;
}

/** What Save writes, as a note and as a doc; null when the switches leave nothing to save. */
export function saveTexts(turn: Turn, choice: SaveChoice): SaveTexts | null {
  const { title: raw, body } = turnToMarkdown(turn, choice);
  // a title is one line: a question typed over several lines would end it early
  const title = raw.replace(/\s+/g, ' ').trim();
  if (!title && !body.trim()) return null;
  return {
    note: joinNote(title, body),
    doc: title ? `# ${title}\n\n${body}`.trimEnd() : body,
  };
}
