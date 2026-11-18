export interface KeeperDeps {
  /** The copy survives the app closing or a reload, so a saved text is safe in its queue. */
  durable: () => boolean;
  /** The row still has an edit that has not reached the server. */
  pending: () => Promise<boolean>;
  /** Called on every change of the copy; returns the unsubscribe. */
  subscribe: (fn: () => void) => () => void;
}

/** The watcher of each draft; a newer save replaces it, so typing offline does not pile them up. */
const keepers = new Map<string, () => void>();

/**
 * A text that reached the local queue no longer needs its draft, unless the queue lives in memory:
 * then the draft stays until the row has nothing left to send. Either way it goes only if it is
 * still this text (`mine`): newer typing has its own draft. `at` names the draft; `clear` removes it.
 */
export function settleDraft(
  deps: KeeperDeps,
  at: string,
  mine: () => boolean,
  clear: () => void,
): void {
  keepers.get(at)?.();
  keepers.delete(at);
  if (deps.durable()) return mine() ? clear() : undefined;
  let stop: () => void = () => undefined;
  let done = false;
  const cancel = () => {
    done = true;
    stop();
  };
  const check = async () => {
    if (done) return;
    const waiting = await deps.pending().catch(() => true);
    if (waiting || done) return;
    cancel();
    if (keepers.get(at) === cancel) keepers.delete(at);
    if (mine()) clear();
  };
  keepers.set(at, cancel);
  stop = deps.subscribe(() => void check());
  void check();
}

/** The copy was forgotten: nothing is watched for any more. */
export function cancelKeepers(): void {
  for (const cancel of keepers.values()) cancel();
  keepers.clear();
}
