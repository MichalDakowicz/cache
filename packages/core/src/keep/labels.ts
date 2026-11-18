import { extractTags } from '../notes/text';

/** What may stand in a tag name, as the body's `#tag` reads it (the same rules as "Add tag…"). */
export const cleanTagName = (raw: string): string =>
  raw
    .trim()
    .replace(/^#+/, '')
    .replace(/[^\p{L}\p{N}_-]/gu, '')
    .replace(/-+$/, '')
    .toLowerCase();

/** Clean, unique tag names a body would read back as tags; the rest (digits, empty, odd) is dropped. */
export function tagsFromLabels(labels: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const label of labels) {
    const name = cleanTagName(label);
    if (name && extractTags(`#${name}`)[0] === name) seen.add(name);
  }
  return [...seen];
}
