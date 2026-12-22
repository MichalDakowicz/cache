import {
  encodeCapture,
  encodeDraft,
  parseCapture,
  parseDraft,
  type Base,
  type CaptureDraft,
  type TextDraft,
} from '@cache/core';
import {
  CAPTURE_DRAFT_KEY,
  docDraftIdsOf,
  docDraftKey as docKey,
  SHARE_DRAFT_KEY,
  draftKeysOf,
  newDocDraftKey as newDocKey,
  newDocTokensOf,
  noteDraftIdsOf,
  noteDraftKey as noteKey,
} from '../../lib/draftKeys';
import { parseShareDraft, type ShareDraftStored } from '../../lib/shareDraft';
import { keyValue, storedKeys } from '../../native/storage';

/*
 * Unsaved text kept in the encrypted key-value store (MMKV, its key in the Keystore), a second
 * safety net next to the in-memory copy: the app can be killed while the queue only lives in
 * memory. Never logged. The wipe paths empty the whole store, drafts included.
 */
const CAPTURE_KEY = CAPTURE_DRAFT_KEY;

const read = (key: string): string | null => {
  try {
    return keyValue.getItem(key);
  } catch {
    return null;
  }
};
/** False when the store refused it: the in-memory copy still retries. */
const write = (key: string, value: string): boolean => {
  try {
    keyValue.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};
const drop = (key: string): void => {
  try {
    keyValue.removeItem(key);
  } catch {
    // nothing to clear
  }
};

export const readNoteDraft = (id: string): TextDraft | null => {
  const raw = read(noteKey(id));
  return raw === null ? null : parseDraft(raw);
};
export const writeNoteDraft = (id: string, body: string, base: Base | null): void =>
  void write(noteKey(id), encodeDraft(body, base));
export const clearNoteDraft = (id: string): void => drop(noteKey(id));

export const readDocDraft = (id: string): TextDraft | null => {
  const raw = read(docKey(id));
  return raw === null ? null : parseDraft(raw);
};
export const writeDocDraft = (id: string, body: string, base: Base | null): boolean =>
  write(docKey(id), encodeDraft(body, base));
export const clearDocDraft = (id: string): void => drop(docKey(id));

/** Throws when the store cannot be read, so a draft that may still be there is never dropped. */
export const readNewDocDraft = (token: string): TextDraft | null => {
  const raw = keyValue.getItem(newDocKey(token));
  return raw === null ? null : parseDraft(raw);
};
/** False when the store refused it. */
export const writeNewDocDraft = (token: string, body: string): boolean =>
  write(newDocKey(token), encodeDraft(body, null));
export const clearNewDocDraft = (token: string): void => drop(newDocKey(token));

const keys = (): string[] => {
  try {
    return storedKeys();
  } catch {
    return [];
  }
};
/** The notes that have a draft stored. */
export const noteDraftIds = (): string[] => noteDraftIdsOf(keys());
/** The docs that have a draft stored. */
export const docDraftIds = (): string[] => docDraftIdsOf(keys());
/** The new docs, not created yet, that have a draft stored. */
export const newDocDraftTokens = (): string[] => newDocTokensOf(keys());
/** Removes every draft (notes, docs and capture): they belong to the server and owner being left. */
export const clearAllDrafts = (): void => draftKeysOf(keys()).forEach(drop);

export const readCaptureDraft = (): CaptureDraft | null => {
  const raw = read(CAPTURE_KEY);
  return raw === null ? null : parseCapture(raw);
};
export const writeCaptureDraft = (draft: CaptureDraft): void =>
  void write(CAPTURE_KEY, encodeCapture(draft));
export const clearCaptureDraft = (): void => drop(CAPTURE_KEY);

export const readShareDraft = (): ShareDraftStored | null => {
  const raw = read(SHARE_DRAFT_KEY);
  return raw === null ? null : parseShareDraft(raw);
};
export const writeShareDraft = (draft: ShareDraftStored): void =>
  void write(SHARE_DRAFT_KEY, JSON.stringify(draft));
