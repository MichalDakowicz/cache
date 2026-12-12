import { isEmptyDoc, type Base } from '@cache/core';
import { createDebouncedSaver } from './debouncedSaver';

export interface DocSaveDeps {
  create: (body: string) => Promise<string>;
  update: (id: string, body: string, base: Base | null) => Promise<void>;
  writeDraft: (id: string | null, body: string, base: Base | null) => void;
  migrateDraft: (id: string, body: string, base: Base | null) => void;
  settle: (id: string, body: string) => void;
  created: (id: string) => void;
  error: (error: unknown) => void;
  idle: () => void;
}

/** Owns the saver for one route, including the transition from a new doc to a stored one. */
export function createDocSaver(
  id: string | null,
  initialBody: string,
  initialBase: Base | null,
  deps: DocSaveDeps,
  savedBody = initialBody,
) {
  let currentId = id;
  let base = initialBase;
  let body = initialBody;
  let mine = initialBody;
  const saver = createDebouncedSaver(
    async (text) => {
      if (!currentId) {
        if (isEmptyDoc(text)) return;
        mine = text;
        const created = await deps.create(text);
        currentId = created;
        // A newer edit may have arrived while create was in flight.
        deps.migrateDraft(created, body, base);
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
    id ? savedBody : undefined,
    deps.idle,
  );

  return {
    change: (text: string) => {
      body = text;
      deps.writeDraft(currentId, text, base);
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
