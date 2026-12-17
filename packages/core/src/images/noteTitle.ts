import { splitNote } from '../noteView/noteText';
import { joinImages, splitImages } from './frame';
import { isImageLine } from './tokens';

const titleOf = (body: string): string => splitNote(splitImages(body).text).title;

/**
 * An image edit on a note (remove, move, put back) keeps whether the note has a title, whatever
 * the image's place was: an untitled note whose first line was the image does not turn its prose
 * into a title, and an image put back at the top does not push a title added since into the text.
 */
export function keepNoteTitle(before: string, after: string): string {
  const was = titleOf(before);
  const frame = splitImages(after);
  const now = splitNote(frame.text).title;
  if (!was && now) return joinImages({ ...frame, text: `\n${frame.text}` });
  if (!was || now) return after;
  const lines = frame.text.split('\n');
  const at = lines.findIndex((l) => !isImageLine(l));
  if (at <= 0 || lines[at]?.trim() !== was) return after;
  const [title] = lines.splice(at, 1);
  return joinImages({ ...frame, text: [title, ...lines].join('\n') });
}
