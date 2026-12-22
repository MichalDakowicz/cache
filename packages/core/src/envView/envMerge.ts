import { parseDotenv, type DotenvEntry, type DotenvLine, type EnvEntry } from '../secrets';
import { keyCount } from './envText';

export interface MergePlan {
  /** lines to append: new keys, each with the comments right above it */
  adds: DotenvLine[];
  /** existing keys whose value changed; `before` is what Undo puts back */
  updates: { id: string; line: DotenvEntry; before: DotenvEntry }[];
  added: number;
  updated: number;
}

type EntryRow = Extract<EnvEntry, { type: 'entry' }>;

/** The line without its row data, as it is saved and serialized. */
export const lineOf = (e: EntryRow): DotenvEntry => {
  const { type, key, value, quote, exported, comment, masked } = e;
  return {
    type,
    key,
    value,
    quote,
    exported,
    ...(comment !== undefined && { comment }),
    ...(masked !== undefined && { masked }),
  };
};

/**
 * What pasting or dropping a .env does to the open file: new keys are added (with the comments
 * directly above them), changed values are updated, nothing is removed. A key repeated in the
 * incoming text counts once, the last one winning, like dotenv. An empty incoming value never
 * replaces a value that is set: that key counts as unchanged.
 */
export function planMerge(existing: EnvEntry[], text: string): MergePlan {
  const have = new Map<string, EntryRow>();
  for (const e of existing) if (e.type === 'entry') have.set(e.key, e);
  const adds: DotenvLine[] = [];
  const addAt = new Map<string, number>();
  const updates = new Map<string, MergePlan['updates'][number]>();
  let comments: DotenvLine[] = [];

  for (const line of parseDotenv(text)) {
    if (line.type === 'blank') comments = [];
    else if (line.type === 'comment') comments.push(line);
    else {
      const old = have.get(line.key);
      // an empty value (a .env.example, a template) never blanks a secret that is already set
      if (old && line.value === '' && old.value !== '') {
        comments = [];
        continue;
      }
      if (old) {
        // a later repeat of an existing key may set it back to what it was
        if (line.value !== old.value) {
          updates.set(line.key, {
            id: old.id,
            before: lineOf(old),
            line: { ...lineOf(old), value: line.value, quote: line.quote },
          });
        } else updates.delete(line.key);
      } else if (addAt.has(line.key)) {
        adds[addAt.get(line.key) as number] = line;
      } else {
        addAt.set(line.key, adds.length + comments.length);
        adds.push(...comments, line);
      }
      comments = [];
    }
  }
  const list = [...updates.values()];
  return {
    adds,
    updates: list,
    added: addAt.size,
    updated: list.length,
  };
}

/** `Added 3 keys · updated 2`; a zero part is left out, and nothing at all gives null. */
export function mergeText(added: number, updated: number): string | null {
  const parts = [
    added > 0 ? `Added ${added} ${added === 1 ? 'key' : 'keys'}` : '',
    updated > 0 ? `${added > 0 ? 'updated' : 'Updated'} ${updated}` : '',
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/** `Added 3 keys · updated 2 · Could not reach the server`: what was done before it stopped. */
export function mergeStoppedText(added: number, updated: number): string {
  const done = mergeText(added, updated);
  return done ? `${done} · Could not reach the server` : 'Could not reach the server';
}

/** Text a .env can be: a NUL byte means a binary file, which is never one. */
export const isEnvText = (text: string): boolean =>
  !text.includes('\0') && keyCount(parseDotenv(text)) > 0;
