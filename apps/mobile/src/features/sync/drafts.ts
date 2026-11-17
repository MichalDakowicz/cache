import { decodeCapture, decodeDraft, encodeCapture, encodeDraft } from '../../lib/draft';
import type { CaptureDraft, Draft } from '../../lib/draft';
import type { Base } from '../../lib/noteRows';
import { keyValue } from '../../native/storage';

/*
 * Unsaved text kept in the encrypted key-value store (MMKV, its key in the Keystore), a second
 * safety net next to the in-memory copy: the app can be killed while the queue only lives in
 * memory. Never logged. The wipe paths empty the whole store, drafts included.
 */
const noteKey = (id: string) => `cache-draft:note:${id}`;
const CAPTURE_KEY = 'cache-draft:capture';

const read = (key: string): string | null => {
  try {
    return keyValue.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string): void => {
  try {
    keyValue.setItem(key, value);
  } catch {
    // the in-memory copy still retries
  }
};
const drop = (key: string): void => {
  try {
    keyValue.removeItem(key);
  } catch {
    // nothing to clear
  }
};

export const readNoteDraft = (id: string): Draft | null => {
  const raw = read(noteKey(id));
  return raw === null ? null : decodeDraft(raw);
};
export const writeNoteDraft = (id: string, body: string, base: Base | null): void =>
  write(noteKey(id), encodeDraft(body, base));
export const clearNoteDraft = (id: string): void => drop(noteKey(id));

export const readCaptureDraft = (): CaptureDraft | null => {
  const raw = read(CAPTURE_KEY);
  return raw === null ? null : decodeCapture(raw);
};
export const writeCaptureDraft = (draft: CaptureDraft): void =>
  write(CAPTURE_KEY, encodeCapture(draft));
export const clearCaptureDraft = (): void => drop(CAPTURE_KEY);
