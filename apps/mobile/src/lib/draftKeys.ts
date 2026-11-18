/** Where unsaved text is kept in the key-value store; one prefix so all of it can be found again. */
export const DRAFT_PREFIX = 'cache-draft:';
const NOTE_PREFIX = `${DRAFT_PREFIX}note:`;

export const noteDraftKey = (id: string): string => `${NOTE_PREFIX}${id}`;
export const CAPTURE_DRAFT_KEY = `${DRAFT_PREFIX}capture`;

/** The stored keys that hold a draft of any kind. */
export const draftKeysOf = (keys: readonly string[]): string[] =>
  keys.filter((key) => key.startsWith(DRAFT_PREFIX));

/** The ids of the notes that have a draft stored. */
export const noteDraftIdsOf = (keys: readonly string[]): string[] =>
  keys.filter((key) => key.startsWith(NOTE_PREFIX)).map((key) => key.slice(NOTE_PREFIX.length));

/**
 * A note draft that is no longer worth keeping: its text is what the row already holds, or the row
 * is really gone. A missing row only counts as gone when the copy is durable and this copy has
 * already had an answer from the server (a fresh file is empty before that), and never for a draft
 * with no base: its note may exist nowhere else, so the note screen keeps offering it.
 */
export const isStaleNoteDraft = (
  draft: { body: string; base: unknown },
  row: { body: string } | null,
  copy: { durable: boolean; pulled: boolean },
): boolean => (row ? row.body === draft.body : copy.durable && copy.pulled && draft.base !== null);
