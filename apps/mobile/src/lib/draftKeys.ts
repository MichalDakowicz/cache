import { randomUuid } from '@cache/core';

/** Where unsaved text is kept in the key-value store; one prefix so all of it can be found again. */
export const DRAFT_PREFIX = 'cache-draft:';
const NOTE_PREFIX = `${DRAFT_PREFIX}note:`;
const DOC_PREFIX = `${DRAFT_PREFIX}doc:`;

export const noteDraftKey = (id: string): string => `${NOTE_PREFIX}${id}`;
export const docDraftKey = (id: string): string => `${DOC_PREFIX}${id}`;
/** One key per doc that is not created yet, named by its saver's token. */
export const newDocDraftKey = (token: string): string => `${NEW_DOC_PREFIX}${token}`;
let made = 0;
/**
 * A fresh new-doc token: the time and a counter (later tokens sort after earlier ones, also within
 * one millisecond), then the id the doc's row will get, decided before it is created.
 */
export const newDocToken = (): string =>
  `${Date.now().toString(36).padStart(9, '0')}${(made++).toString(36).padStart(6, '0')}-${randomUuid()}`;
/** The id of the row a new-doc token's doc is created as. */
export const docIdOfToken = (token: string): string => token.slice(token.indexOf('-') + 1);
// not under DOC_PREFIX, so the stale sweep (which only reads doc ids) never touches these
const NEW_DOC_PREFIX = `${DRAFT_PREFIX}new-doc:`;
export const CAPTURE_DRAFT_KEY = `${DRAFT_PREFIX}capture`;
export const SHARE_DRAFT_KEY = `${DRAFT_PREFIX}share`;

/** The stored keys that hold a draft of any kind. */
export const draftKeysOf = (keys: readonly string[]): string[] =>
  keys.filter((key) => key.startsWith(DRAFT_PREFIX));

/** The ids of the notes that have a draft stored. */
export const noteDraftIdsOf = (keys: readonly string[]): string[] =>
  keys.filter((key) => key.startsWith(NOTE_PREFIX)).map((key) => key.slice(NOTE_PREFIX.length));

/** The ids of the docs that have a draft stored. */
export const docDraftIdsOf = (keys: readonly string[]): string[] =>
  keys.filter((key) => key.startsWith(DOC_PREFIX)).map((key) => key.slice(DOC_PREFIX.length));

/** The tokens of the new docs that have a draft stored. */
export const newDocTokensOf = (keys: readonly string[]): string[] =>
  keys
    .filter((key) => key.startsWith(NEW_DOC_PREFIX))
    .map((key) => key.slice(NEW_DOC_PREFIX.length));

/**
 * A note draft that is no longer worth keeping: its text is what the row already holds, or the row
 * is really gone. A missing row only counts as gone when the copy is durable and this copy has
 * already had an answer from the server (a fresh file is empty before that), and never for a draft
 * with no base: its note may exist nowhere else, so the note screen keeps offering it.
 */
export const isStaleDraft = (
  draft: { body: string; base: unknown },
  row: { body: string } | null,
  copy: { durable: boolean; pulled: boolean },
): boolean => (row ? row.body === draft.body : copy.durable && copy.pulled && draft.base !== null);
