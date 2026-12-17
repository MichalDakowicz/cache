import type { Base } from '@cache/core';
import { createDebouncedSaver } from './debouncedSaver';
import { readOnly, resolveDocStart, type DocDraftStore } from './docSaveStart';
import { docIdOfToken, newDocToken } from './draftKeys';
import { UNKNOWN_BASE } from './draftStart';
import { isBlankNewDoc } from './newDocBody';
import { createSentTexts } from './storedText';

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
  /**
   * The doc draft of the row `id` is stored: `done` runs once the row survives a restart (at once
   * when the copy is durable, else once it has reached the server). Until then the new-doc key,
   * which can create the row again, stays.
   */
  retire: (id: string, done: () => void) => void;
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
  let sent = createSentTexts(start.body);
  let opened = false;
  /** The new-doc token this route takes: its key holds the text until the row is safe. */
  let want: string | null = null;
  // `want` once this saver owns it in `live`: only the owner writes, creates, clears or releases
  let token: string | null = null;
  let retiring = false;
  /** A row under `token` can only hold text this saver sent: false for an adopted or handed-over one's. */
  let ours = true;
  /** A handed-over route whose draft is gone: its text is the first one handed over, maybe stale. */
  let stale = false;
  /** One owner per token: a second screen on the same one waits until the first lets go. */
  const own = () => {
    if (token || currentId || !want || live.has(want)) return;
    token = want;
    live.add(token);
  };
  /** The doc draft is stored (`stored`): the new-doc key goes once the row is safe. */
  const settleNew = (stored: boolean) => {
    if (!stored || !token || !currentId || retiring) return;
    retiring = true;
    const held = token;
    deps.retire(currentId, () => {
      drafts.clearNew(held);
      live.delete(held);
      token = null;
      want = null;
    });
  };
  const saver = createDebouncedSaver(
    async (text) => {
      if (!currentId) {
        own();
        if (isBlankNewDoc(text) || !token) return;
        mine = text;
        const unsend = sent.add(text);
        const rowId = docIdOfToken(token);
        let bindOnly = false;
        try {
          // a process killed after the row was stored left its key behind: write into that row, on
          // an unknown base (the row may hold a newer edit), so the engine parks what differs
          const stored = await deps.stored(rowId);
          // a stale replay never goes over its row: it binds to it and shows what is stored
          bindOnly = stored !== null && stale && text === start.body;
          if (stored === null) {
            ours = true;
            await deps.create(text, rowId);
          } else if (stored !== text) {
            if (!ours) base = UNKNOWN_BASE;
            if (!bindOnly) await deps.update(rowId, text, base);
          }
        } catch (e) {
          unsend();
          throw e;
        }
        currentId = rowId;
        // a newer edit may have arrived while create was in flight
        settleNew(bindOnly && body === text ? true : drafts.writeDoc(rowId, body, base));
        deps.created(rowId);
        if (!bindOnly) deps.settle(rowId, text);
      } else {
        mine = text;
        const unsend = sent.add(text);
        try {
          await deps.update(currentId, text, base);
        } catch (e) {
          unsend();
          throw e;
        }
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
        sent = createSentTexts(start.body);
        want = id ? null : (start.adopted ?? newDocToken());
        // a handed-over route may be replayed after an earlier screen already stored its row
        ours = !start.adopted;
        stale = handoff !== null && !start.restored;
      }
      own();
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
      own();
      if (currentId) {
        // a retained new-doc key replays on restart: it keeps the latest text until retired
        if (token) drafts.writeNew(token, text);
        settleNew(drafts.writeDoc(currentId, text, base));
      } else if (token) {
        if (isBlankNewDoc(text)) drafts.clearNew(token);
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
        // a key still waiting for its row to be safe stays claimed until then
        if (!token || retiring) return;
        live.delete(token);
        token = null;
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
    /** Whether this saver sent (or opened with) this text: a copy of it coming back is its own. */
    sent: (text: string) => sent.has(text),
    settleSent: (text: string) => sent.settle(text),
    body: () => body,
  };
}
