import { isEmptyDoc, type Base, type TextDraft } from '@cache/core';
import { draftStart } from './draftStart';

export interface DocDraftStore {
  readDoc: (id: string) => TextDraft | null;
  /** False when the draft could not be stored. */
  writeDoc: (id: string, body: string, base: Base | null) => boolean;
  clearDoc: (id: string) => void;
  /** The tokens of the stored new-doc drafts. */
  newTokens: () => string[];
  /** Throws when the store cannot be read. */
  readNew: (token: string) => TextDraft | null;
  writeNew: (token: string, body: string) => void;
  clearNew: (token: string) => void;
}

export interface DocStart {
  body: string;
  base: Base | null;
  restored: boolean;
  /** The new-doc draft this route takes over, if any. */
  adopted: string | null;
  createOnOpen: boolean;
}

/**
 * The newest new-doc draft no saver owns: left by a process that died or a create that failed
 * after its screen closed. Empty or invalid ones on the way are dropped; one the store could not
 * read is skipped and kept.
 */
function adoptOrphan(
  drafts: Pick<DocDraftStore, 'newTokens' | 'readNew' | 'clearNew'>,
  live: ReadonlySet<string>,
): { token: string; body: string } | null {
  const tokens = drafts
    .newTokens()
    .filter((token) => !live.has(token))
    .sort()
    .reverse();
  for (const token of tokens) {
    let draft: TextDraft | null;
    try {
      draft = drafts.readNew(token);
    } catch {
      continue;
    }
    if (draft && !isEmptyDoc(draft.body)) return { token, body: draft.body };
    drafts.clearNew(token);
  }
  return null;
}

/** The handed-over draft's text; the route's own text when it is gone, empty or unreadable. */
function handedBody(drafts: Pick<DocDraftStore, 'readNew'>, token: string, initialBody: string) {
  try {
    const draft = drafts.readNew(token);
    return draft && !isEmptyDoc(draft.body) ? draft.body : initialBody;
  } catch {
    return initialBody;
  }
}

/**
 * Resolves the initial body, base and new-doc draft for an open doc route. `handoff` is the token
 * of the new-doc draft the capture bar stored for this route: it takes that one, never an orphan.
 */
export function resolveDocStart(
  id: string | null,
  initialBody: string,
  base: Base | null,
  drafts: DocDraftStore,
  live: ReadonlySet<string>,
  handoff: string | null = null,
): DocStart {
  if (!id && handoff) {
    const body = handedBody(drafts, handoff, initialBody);
    return { body, base: null, restored: false, adopted: handoff, createOnOpen: !isEmptyDoc(body) };
  }
  if (!id) {
    const fresh = { body: initialBody, base: null, restored: false, adopted: null };
    // a capture-started doc has its own text and never takes over another's draft
    if (!isEmptyDoc(initialBody)) return { ...fresh, createOnOpen: true };
    const orphan = adoptOrphan(drafts, live);
    if (!orphan) return { ...fresh, createOnOpen: false };
    return {
      ...fresh,
      body: orphan.body,
      restored: true,
      adopted: orphan.token,
      createOnOpen: true,
    };
  }
  const draft = drafts.readDoc(id);
  const stored = { body: initialBody, base };
  const start = draftStart(draft, stored);
  if (start.kind === 'restore') {
    return {
      body: start.body,
      base: start.base,
      restored: true,
      adopted: null,
      createOnOpen: false,
    };
  }
  if (draft) drafts.clearDoc(id);
  return { ...stored, restored: false, adopted: null, createOnOpen: false };
}

/** The same store, but nothing is cleared: what a render may look at without changing it. */
export const readOnly = (drafts: DocDraftStore): DocDraftStore => ({
  ...drafts,
  clearDoc: () => undefined,
  clearNew: () => undefined,
});
