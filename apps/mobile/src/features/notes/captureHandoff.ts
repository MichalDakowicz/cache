import { isEmptyDoc } from '@cache/core';
import { newDocToken } from '../../lib/draftKeys';
import { newDocInitialBody } from '../../lib/newDocBody';
import { clearCaptureDraft, writeNewDocDraft } from '../sync/drafts';

/**
 * Hands what the capture bar holds to a new doc: the doc's draft is stored first, and only then
 * the capture draft goes, so a kill in between loses nothing. Null when the doc's draft could not
 * be stored: the capture draft stays. No note is made.
 */
export function handCaptureToDoc(
  title: string,
  body: string,
): { token: string; body: string } | null {
  const doc = newDocInitialBody(title, body);
  const token = newDocToken();
  if (!isEmptyDoc(doc) && !writeNewDocDraft(token, doc)) return null;
  clearCaptureDraft();
  return { token, body: doc };
}
