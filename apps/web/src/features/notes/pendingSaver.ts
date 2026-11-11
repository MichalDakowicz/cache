import { clearDraft, writeDraft, type DraftKind } from '../docs/draft';
import { createRetryLoop } from '../docs/retryLoop';
import type { Base } from '../sync/writes';
import { failKind, type FailKind } from './saveToast';

/**
 * Holds the latest unsaved text of one note or doc: a pause after typing saves it, saves run one
 * at a time in order, and a failed save stays pending and is retried on a backoff, or at once on
 * `retryNow`. Only errors worth repeating are retried; a permanent one stops, tells the user once
 * and keeps the text in the local draft.
 */
export interface PendingSaver {
  set: (body: string) => void;
  flush: () => Promise<void>;
  /** Tries a still-pending save right now (the network or the tab came back). */
  retryNow: () => void;
  /** Forgets the pending text (it went somewhere else). */
  discard: () => void;
  /** The latest text that is not known to be on the server, or null. */
  peek: () => string | null;
  /** True while text is waiting or a write is running. */
  busy: () => boolean;
  /** The page is going away: writes what is pending to the queue now. */
  leave: () => void;
  /** Stops the timers. */
  dispose: () => void;
}

export interface SaverHooks {
  /**
   * Mirrors the unsaved text into localStorage under this id, with the version it is typed on.
   * `allowed` false (the local copy was wiped by a sign-out) keeps the text in memory only.
   */
  draft?: {
    kind: DraftKind;
    id: string;
    base?: () => Base | null;
    allowed?: () => boolean;
  };
  onError?: (kind: FailKind) => void;
  /**
   * What to do with the stored draft once `body` is saved. Default: remove it. A copy that cannot
   * survive a reload keeps the draft until the server has the text.
   */
  keepDraft?: (body: string) => void;
  /** Nothing is waiting and nothing is running any more. */
  onIdle?: () => void;
}

export function createPendingSaver(
  write: (body: string) => Promise<void>,
  delay: number,
  hooks: SaverHooks = {},
): PendingSaver {
  let pending: string | null = null;
  let unsaved: string | null = null;
  let seq = 0;
  let running = 0;
  let told: FailKind | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<void> = Promise.resolve();
  const retry = createRetryLoop(
    () => flush(),
    () => pending !== null,
  );

  const busy = () => pending !== null || running > 0;
  const settle = () => {
    if (busy()) return;
    retry.stop();
    hooks.onIdle?.();
  };
  const forget = (saved?: string) => {
    unsaved = null;
    if (!hooks.draft) return;
    if (saved !== undefined && hooks.keepDraft) hooks.keepDraft(saved);
    else clearDraft(hooks.draft.kind, hooks.draft.id);
  };
  const tell = (kind: FailKind) => {
    if (told !== kind) hooks.onError?.(kind);
    told = kind;
  };

  function flush(): Promise<void> {
    clearTimeout(timer);
    if (pending === null) return chain;
    const body = pending;
    const mine = seq;
    pending = null;
    running += 1;
    chain = chain.then(async () => {
      try {
        await write(body);
        told = null;
        retry.reset();
        if (seq === mine) forget(body);
      } catch (error) {
        const kind = failKind(error);
        tell(kind);
        // a newer edit has superseded this one, so it must not come back and overwrite it
        if (kind !== 'permanent' && seq === mine) pending = body;
        if (kind !== 'permanent' && pending !== null) retry.failed();
      } finally {
        running -= 1;
        settle();
      }
    });
    return chain;
  }

  return {
    set: (body) => {
      pending = body;
      unsaved = body;
      seq += 1;
      const draft = hooks.draft;
      if (draft && (draft.allowed?.() ?? true)) {
        writeDraft(draft.kind, draft.id, body, draft.base?.() ?? null);
      }
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), delay);
    },
    flush,
    retryNow: retry.now,
    discard: () => {
      clearTimeout(timer);
      pending = null;
      seq += 1;
      forget();
      settle();
    },
    peek: () => unsaved,
    busy,
    leave: () => void flush(),
    dispose: () => {
      clearTimeout(timer);
      retry.stop();
    },
  };
}
