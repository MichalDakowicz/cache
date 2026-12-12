import { isEmptyDoc, type Base, type TextDraft } from '@cache/core';
import { createDebouncedSaver } from './debouncedSaver';
import { draftStart } from './draftStart';
import { newDocToken } from './draftKeys';

export interface DocDraftStore {
  readDoc: (id: string) => TextDraft | null;
  writeDoc: (id: string, body: string, base: Base | null) => void;
  clearDoc: (id: string) => void;
  /** The tokens of the stored new-doc drafts. */
  newTokens: () => string[];
  readNew: (token: string) => TextDraft | null;
  writeNew: (token: string, body: string) => void;
  clearNew: (token: string) => void;
}

export interface DocSaveDeps {
  drafts: DocDraftStore;
  /** New-doc tokens a saver in this process owns; shared by every saver. */
  live: Set<string>;
  create: (body: string) => Promise<string>;
  update: (id: string, body: string, base: Base | null) => Promise<void>;
  settle: (id: string, body: string) => void;
  created: (id: string) => void;
  error: (error: unknown) => void;
  idle: () => void;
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
 * after its screen closed. Empty or unreadable ones on the way are dropped.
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
    const draft = drafts.readNew(token);
    if (draft && !isEmptyDoc(draft.body)) return { token, body: draft.body };
    drafts.clearNew(token);
  }
  return null;
}

/** Resolves the initial body, base and new-doc draft for an open doc route. */
export function resolveDocStart(
  id: string | null,
  initialBody: string,
  base: Base | null,
  drafts: DocDraftStore,
  live: ReadonlySet<string>,
): DocStart {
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

/** Owns the saver for one route, including the transition from a new doc to a stored one. */
export function createDocSaver(
  id: string | null,
  initialBody: string,
  initialBase: Base | null,
  deps: DocSaveDeps,
) {
  const { drafts, live } = deps;
  const start = resolveDocStart(id, initialBody, initialBase, drafts, live);
  let currentId = id;
  let base = start.base;
  let body = start.body;
  let mine = start.body;
  let opened = false;
  // the key that holds this doc's text until it is created; only this saver ever clears it
  let token = id ? null : (start.adopted ?? newDocToken());
  if (token) live.add(token);
  const release = () => {
    if (token) live.delete(token);
    token = null;
  };
  const saver = createDebouncedSaver(
    async (text) => {
      if (!currentId) {
        if (isEmptyDoc(text)) return;
        mine = text;
        const created = await deps.create(text);
        currentId = created;
        // a newer edit may have arrived while create was in flight
        drafts.writeDoc(created, body, base);
        if (token) drafts.clearNew(token);
        release();
        deps.created(created);
        deps.settle(created, text);
      } else {
        mine = text;
        await deps.update(currentId, text, base);
        deps.settle(currentId, text);
      }
    },
    300,
    deps.error,
    id ? initialBody : undefined,
    deps.idle,
  );

  return {
    start: start.body,
    open: (): Promise<void> => {
      if (opened) return Promise.resolve();
      opened = true;
      if (start.createOnOpen) {
        if (token) drafts.writeNew(token, body);
        saver.set(body);
        return saver.flush();
      }
      if (start.restored) saver.set(body);
      return Promise.resolve();
    },
    change: (text: string) => {
      body = text;
      if (currentId) {
        drafts.writeDoc(currentId, text, base);
      } else if (token) {
        if (isEmptyDoc(text)) drafts.clearNew(token);
        else drafts.writeNew(token, text);
      }
      saver.set(text);
    },
    queue: saver.set,
    flush: saver.flush,
    /** Call once no write is running: a failed create's draft is then left for a later new doc. */
    dispose: () => {
      saver.dispose();
      release();
    },
    busy: saver.busy,
    known: (text: string) => {
      body = text;
      saver.known(text);
    },
    rebase: (next: Base | null) => {
      base = next;
    },
    rebaseStored: (storedBody: string, storedBase: Base | null) => {
      if (storedBody === body && storedBody === mine && !saver.busy()) base = storedBase ?? base;
    },
    base: () => base,
    mine: () => mine,
    body: () => body,
  };
}
