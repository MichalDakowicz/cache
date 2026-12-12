import { isEmptyDoc, type Base, type TextDraft } from '@cache/core';
import { createDebouncedSaver } from './debouncedSaver';
import { draftStart } from './draftStart';

export interface DocDraftStore {
  readDoc: (id: string) => TextDraft | null;
  writeDoc: (id: string, body: string, base: Base | null) => void;
  clearDoc: (id: string) => void;
  readNew: () => TextDraft | null;
  writeNew: (body: string) => void;
  clearNew: () => void;
}

export interface DocSaveDeps {
  drafts: DocDraftStore;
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
  usesNewDraft: boolean;
  createOnOpen: boolean;
}

/** Resolves the initial body, base and new-doc draft ownership for an open doc route. */
export function resolveDocStart(
  id: string | null,
  initialBody: string,
  base: Base | null,
  drafts: Pick<DocDraftStore, 'readDoc' | 'clearDoc' | 'readNew' | 'clearNew'>,
): DocStart {
  if (!id) {
    if (!isEmptyDoc(initialBody)) {
      return {
        body: initialBody,
        base: null,
        restored: false,
        usesNewDraft: false,
        createOnOpen: true,
      };
    }
    const draft = drafts.readNew();
    if (draft && !isEmptyDoc(draft.body)) {
      return {
        body: draft.body,
        base: null,
        restored: true,
        usesNewDraft: true,
        createOnOpen: false,
      };
    }
    if (draft) drafts.clearNew();
    return {
      body: initialBody,
      base: null,
      restored: false,
      usesNewDraft: true,
      createOnOpen: false,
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
      usesNewDraft: false,
      createOnOpen: false,
    };
  }
  if (draft) drafts.clearDoc(id);
  return { ...stored, restored: false, usesNewDraft: false, createOnOpen: false };
}

/** Owns the saver for one route, including the transition from a new doc to a stored one. */
export function createDocSaver(
  id: string | null,
  initialBody: string,
  initialBase: Base | null,
  deps: DocSaveDeps,
) {
  const start = resolveDocStart(id, initialBody, initialBase, deps.drafts);
  let currentId = id;
  let base = start.base;
  let body = start.body;
  let mine = start.body;
  let opened = false;
  const saver = createDebouncedSaver(
    async (text) => {
      if (!currentId) {
        if (isEmptyDoc(text)) return;
        mine = text;
        const created = await deps.create(text);
        currentId = created;
        // A newer edit may have arrived while create was in flight.
        deps.drafts.writeDoc(created, body, base);
        if (start.usesNewDraft) deps.drafts.clearNew();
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
        // shortcut: capture-started docs skip the new-doc key for the brief window until local createRow lands
        saver.set(body);
        return saver.flush();
      }
      if (start.restored) saver.set(body);
      return Promise.resolve();
    },
    change: (text: string) => {
      body = text;
      if (currentId) {
        deps.drafts.writeDoc(currentId, text, base);
      } else if (start.usesNewDraft) {
        if (isEmptyDoc(text)) deps.drafts.clearNew();
        else deps.drafts.writeNew(text);
      }
      saver.set(text);
    },
    queue: saver.set,
    flush: saver.flush,
    dispose: saver.dispose,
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
