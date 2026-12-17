import { vi } from 'vitest';
import type { Base, TextDraft } from '@cache/core';
import { createDocSaver, type DocDraftStore, type DocSaveDeps } from './docSaveSteps';

export type Drafts = Map<string, TextDraft>;
export const NEW = 'new:';

/** The new-doc drafts in the mocked store, as token → body. */
export const newDrafts = (drafts: Drafts): Record<string, string> =>
  Object.fromEntries(
    [...drafts]
      .filter(([key]) => key.startsWith(NEW))
      .map(([key, d]) => [key.slice(NEW.length), d.body]),
  );

export function setup(
  options: {
    id?: string | null;
    initialBody?: string;
    drafts?: Drafts;
    live?: Set<string>;
    /** Rows already stored (id → body), as if an earlier process created them. */
    rows?: Map<string, string>;
    claim?: boolean;
    /** Tokens the store fails to read. */
    unreadable?: string[];
    /** The new-doc draft the capture bar handed over. */
    handoff?: string | undefined;
    /** How the row becomes safe; at once (a durable copy) unless given. */
    retire?: DocSaveDeps['retire'];
  } = {},
) {
  const { id = null, initialBody = '# ', drafts = new Map(), live = new Set<string>() } = options;
  const rows = options.rows ?? new Map<string, string>();
  const writes: string[] = [];
  const bases: (Base | null)[] = [];
  let failDocWrite = false;
  let release: (() => void) | undefined;
  let blocked = false;
  let failCreate = false;
  const store: DocDraftStore = {
    readDoc: (docId) => drafts.get(docId) ?? null,
    writeDoc: (docId, body, base) => !failDocWrite && !!drafts.set(docId, { body, base }),
    clearDoc: (docId) => void drafts.delete(docId),
    newTokens: () => Object.keys(newDrafts(drafts)),
    readNew: (token) => {
      if (options.unreadable?.includes(token)) throw new Error('store');
      return drafts.get(NEW + token) ?? null;
    },
    writeNew: (token, body) => void drafts.set(NEW + token, { body, base: null }),
    clearNew: (token) => void drafts.delete(NEW + token),
  };
  const wait = async () => {
    if (blocked)
      await new Promise<void>((resolve) => {
        release = resolve;
      });
  };
  const deps: DocSaveDeps = {
    drafts: store,
    live,
    create: vi.fn(async (body, rowId) => {
      writes.push(`create:${body}`);
      await wait();
      if (failCreate) throw new Error('offline');
      rows.set(rowId, body);
    }),
    stored: async (rowId) => rows.get(rowId) ?? null,
    update: vi.fn(async (docId, body, base) => {
      writes.push(`update:${docId}:${body}`);
      rows.set(docId, body);
      bases.push(base);
      await wait();
    }),
    settle: (docId, body) => {
      if (drafts.get(docId)?.body === body) drafts.delete(docId);
    },
    created: vi.fn(),
    error: vi.fn(),
    idle: vi.fn(),
    // a durable copy: the row is safe as soon as it is queued
    retire: options.retire ?? ((_id, done) => done()),
  };
  const saver = createDocSaver(id, initialBody, null, deps, options.handoff ?? null);
  if (options.claim !== false) saver.claim();
  return {
    saver,
    /** The id of the row created (or written into) first. */
    createdId: () => (deps.created as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as string,
    setFailDocWrite: (next: boolean) => {
      failDocWrite = next;
    },
    deps,
    drafts,
    live,
    writes,
    bases,
    block: () => {
      blocked = true;
    },
    release: () => {
      blocked = false;
      release?.();
    },
    setFailCreate: (next: boolean) => {
      failCreate = next;
    },
  };
}
