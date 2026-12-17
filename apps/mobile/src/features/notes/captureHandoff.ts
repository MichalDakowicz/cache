import type { CaptureDraft } from '@cache/core';
import { newDocToken } from '../../lib/draftKeys';
import { isBlankNewDoc, newDocInitialBody } from '../../lib/newDocBody';
import { clearCaptureDraft, writeCaptureDraft, writeNewDocDraft } from '../sync/drafts';

/**
 * Hands what the capture bar holds to a new doc. The doc's token is kept with the capture draft,
 * then the doc's draft is stored, and only then the capture draft goes: a kill before the clear
 * leaves the bar's text, and a retry (the draft's `docToken`) takes the same doc again; a kill
 * after it leaves the doc's draft for the next blank doc. An empty bar hands over nothing (no
 * token), so its blank doc can take such a draft. Null when the doc's draft could not be stored:
 * the capture draft stays. No note is made.
 */
export function handCaptureToDoc(draft: CaptureDraft): { token?: string; body: string } | null {
  const doc = newDocInitialBody(draft.title, draft.body);
  if (isBlankNewDoc(doc)) {
    clearCaptureDraft();
    return { body: doc };
  }
  const token = draft.docToken ?? newDocToken();
  writeCaptureDraft({
    title: draft.title,
    body: draft.body,
    pinned: draft.pinned,
    docToken: token,
  });
  if (!writeNewDocDraft(token, doc)) return null;
  clearCaptureDraft();
  return { token, body: doc };
}
