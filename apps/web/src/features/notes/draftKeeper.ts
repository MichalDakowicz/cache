import { clearDraft, readDraft, type DraftKind } from '../docs/draft';

export interface DraftKeeperDeps {
  /** The local copy survives a reload (IndexedDB), so a saved text is safe in its queue. */
  durable: () => boolean;
  /** The row still has an edit that has not reached the server. */
  pending: () => Promise<boolean>;
  /** Called on every change of the copy; returns the unsubscribe. */
  subscribe: (fn: () => void) => () => void;
}

/**
 * A text that reached the local queue no longer needs its draft, unless the queue lives in memory:
 * then the draft stays until the row has nothing left to send, and only if it is still this text.
 */
export function settleDraft(
  deps: DraftKeeperDeps,
  kind: DraftKind,
  id: string,
  body: string,
): void {
  if (deps.durable()) return clearDraft(kind, id);
  let stop: () => void = () => undefined;
  let done = false;
  const check = async () => {
    if (done) return;
    const waiting = await deps.pending().catch(() => true);
    if (waiting || done) return;
    done = true;
    stop();
    if (readDraft(kind, id) === body) clearDraft(kind, id);
  };
  stop = deps.subscribe(() => void check());
  void check();
}
