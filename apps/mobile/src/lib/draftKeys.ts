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
 * A note draft that is no longer worth keeping: its text is what the row already holds, or (when
 * the copy is durable, so a missing row is really gone) the row no longer exists.
 */
export const isStaleNoteDraft = (
  draftBody: string,
  row: { body: string } | null,
  durable: boolean,
): boolean => (row ? row.body === draftBody : durable);
