import { isEmptyDoc, type Base } from '@cache/core';
import { createDebouncedSaver } from './debouncedSaver';
import { readOnly, resolveDocStart, type DocDraftStore } from './docSaveStart';
import { docIdOfToken, newDocToken } from './draftKeys';
import { UNKNOWN_BASE } from './draftStart';

export type { DocDraftStore } from './docSaveStart';

export interface DocSaveDeps {
  drafts: DocDraftStore;
  /** New-doc tokens a saver in this process owns; shared by every saver. */
  live: Set<string>;
  /** Creates the doc as the row `id`. */
  create: (body: string, id: string) => Promise<void>;
  /** The stored body of the row `id`, or null when it is not stored (no create got that far). */
  stored: (id: string) => Promise<string | null>;
  update: (id: string, body: string, base: Base | null) => Promise<void>;
  settle: (id: string, body: string) => void;
  created: (id: string) => void;
  error: (error: unknown) => void;
  idle: () => void;
}

/**
 * Owns the saver for one route, including the transition from a new doc to a stored one. Making
 * it changes nothing: `claim` (on mount) takes over its drafts, `leave` (on unmount) lets go.
 */
export function createDocSaver(
  id: string | null,
  initialBody: string,
  initialBase: Base | null,
  deps: DocSaveDeps,
  /** The new-doc draft the capture bar stored for this route (see `resolveDocStart`). */
  handoff: string | null = null,
) {
  const { drafts, live } = deps;
  let start = resolveDocStart(id, initialBody, initialBase, readOnly(drafts), live, handoff);
  let claimed = false;
  let active = false;
  let currentId = id;
  let base = start.base;
  let body = start.body;
  let mine = start.body;
  let opened = false;
  // the key that holds this doc's text until its doc draft is stored; only this saver clears it
  let token: string | null = null;
  /** A row under `token` can only hold text this saver sent: false for an adopted orphan's. */
  let ours = true;
  /** The doc draft is stored (`stored`): the new-doc key is no longer needed. */
  const settleNew = (stored: boolean) => {
    if (!stored || !token) return;
    drafts.clearNew(token);
    live.delete(token);
    token = null;
  };
  const saver = createDebouncedSaver(
    async (text) => {
      if (!currentId) {
        if (isEmptyDoc(text) || !token) return;
        mine = text;
        const rowId = docIdOfToken(token);
        // a process killed after the row was stored left its key behind: write into that row, on
        // an unknown base (the row may hold a newer edit), so the engine parks what differs
        const stored = await deps.stored(rowId);
        if (stored === null) {
          ours = true;
          await deps.create(text, rowId);
        } else if (stored !== text) {
          if (!ours) base = UNKNOWN_BASE;
          await deps.update(rowId, text, base);
        }
        currentId = rowId;
        // a newer edit may have arrived while create was in flight
        settleNew(drafts.writeDoc(rowId, body, base));
        deps.created(rowId);
        deps.settle(rowId, text);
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
    /** The text the editor opens with; final once claimed. */
    start: () => start.body,
    /** Takes over this route's drafts; safe to call again after `leave` (the same ones are kept). */
    claim: (): string => {
      active = true;
      if (!claimed) {
        claimed = true;
        start = resolveDocStart(id, initialBody, initialBase, drafts, live, handoff);
        base = start.base;
        body = start.body;
        mine = start.body;
        token = id ? null : (start.adopted ?? newDocToken());
        // a handed-over token is fresh: no earlier process can have stored a row under it
        ours = !start.adopted || start.adopted === handoff;
      }
      if (token) live.add(token);
      return start.body;
    },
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
        // a retained new-doc key replays on restart: it keeps the latest text until retired
        if (token) drafts.writeNew(token, text);
        settleNew(drafts.writeDoc(currentId, text, base));
      } else if (token) {
        if (isEmptyDoc(text)) drafts.clearNew(token);
        else drafts.writeNew(token, text);
      }
      saver.set(text);
    },
    queue: saver.set,
    flush: saver.flush,
    /**
     * Saves what waits, then lets go of the drafts (a failed create's is left for a later new doc),
     * unless the route was claimed again meanwhile.
     */
    leave: (): Promise<void> => {
      active = false;
      return saver.flush().then(() => {
        if (active) return;
        saver.dispose();
        if (token) live.delete(token);
      });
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
