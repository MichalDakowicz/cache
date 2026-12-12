import { onRowSaved } from '../../sync/saved';
import type { ContentTable } from '../../sync/types';
import { unlessKeptOut } from '../../noteWork/keepOut';
import { aiCatchup, aiEmbed } from '../api';
import { runCatchup, withIndexLock, type CatchupStep, type LockManagerLike } from './catchupLoop';
import { createEmbedQueue } from './embedQueue';
import { EMBED_DELAY_MS, createEmbedScheduler } from './embedScheduler';

export interface IndexingDeps {
  /** Cache is open (not locked or signed out) and the server can be reached. */
  ready: () => boolean;
  /** Cache is open right now. */
  isOpen: () => boolean;
  readRow: (table: ContentTable, id: string) => Promise<Record<string, unknown> | null>;
  onEnterOpen: (callback: () => void) => () => void;
  onLeaveOpen: (callback: () => void) => () => void;
  /** Calls back when the device may reach the server again (back online, back to the front). */
  onWake: (callback: () => void) => () => void;
  /** One catch-up loop at a time across the tabs of a browser; apps with one process leave it out. */
  locks?: LockManagerLike | undefined;
  /** Tells whether a catch-up loop is embedding right now. */
  setIndexing?: (running: boolean) => void;
  catchup?: () => Promise<CatchupStep>;
  embed?: (kind: 'note' | 'doc', id: string) => Promise<unknown>;
  delayMs?: number;
}

/**
 * The indexing that follows an app's sync: a saved row is embedded once it has been quiet for a
 * while (one embed at a time, a burst goes to catch-up), and a catch-up pass runs whenever the app
 * becomes open (start, unlock) or wakes (back online, back to the front). A row that is kept out of
 * AI is never handed on. The server's Ollama does the work; a failure is retried by the next trigger.
 */
export function createAiIndexing(deps: IndexingDeps) {
  const catchup = deps.catchup ?? (() => aiCatchup());
  const embed = deps.embed ?? ((kind, id) => aiEmbed(kind, id));
  let running: Promise<void> | null = null;

  async function loop(): Promise<void> {
    deps.setIndexing?.(true);
    try {
      await runCatchup(catchup, deps.ready);
    } finally {
      deps.setIndexing?.(false);
    }
  }

  /** Embeds everything the server has not indexed yet, one loop at a time. Nothing while locked or offline. */
  function startCatchup(): Promise<void> {
    running ??= withIndexLock(loop, deps.locks)
      .catch(() => undefined)
      .finally(() => {
        running = null;
      });
    return running;
  }

  /** Returns what stops it all. */
  function start(): () => void {
    const begin = () => void startCatchup();
    const queue = createEmbedQueue(
      (table, id) =>
        deps.ready() ? embed(table === 'notes' ? 'note' : 'doc', id) : Promise.resolve(),
      begin,
    );
    const scheduler = createEmbedScheduler(
      unlessKeptOut(deps.readRow, queue.add),
      deps.delayMs ?? EMBED_DELAY_MS,
    );
    const cancel = () => {
      scheduler.cancel();
      queue.clear();
    };
    const stops = [
      onRowSaved(scheduler.push),
      deps.onLeaveOpen(cancel),
      deps.onEnterOpen(begin),
      deps.onWake(begin),
    ];
    if (deps.isOpen()) begin();
    return () => {
      cancel();
      stops.forEach((stop) => stop());
    };
  }

  return { start, startCatchup };
}
