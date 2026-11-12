import { aiCatchup, aiEmbed, aiWarm, onRowSaved } from '@cache/core';
import { lockState, onEnterOpen, onLeaveOpen } from '../lock/lockStore';
import { readRow } from '../sync/writes';
import { unlessKeptOut } from './keepOut';
import { EMBED_DELAY_MS, createEmbedScheduler } from './embedScheduler';
import { createEmbedQueue } from './embedQueue';
import { runCatchup, withIndexLock } from './catchupLoop';
import { setIndexing } from './indexingState';
import { createWarmer } from './warm';

const ready = (): boolean => lockState().phase === 'open' && navigator.onLine;

/** Loads the search model on the server ahead of the first Ctrl K search. */
export const warmSearch = createWarmer(() => aiWarm(), ready);

async function loop(): Promise<void> {
  setIndexing(true);
  try {
    await runCatchup(() => aiCatchup(), ready);
  } finally {
    setIndexing(false);
  }
}

let running: Promise<void> | null = null;

/**
 * Embeds everything the server has not indexed yet, one loop at a time per browser. Does nothing
 * while locked or offline; the server's Ollama does the work and a failure is simply retried by the
 * next trigger.
 */
export function startCatchup(): Promise<void> {
  running ??= withIndexLock(loop, typeof navigator === 'undefined' ? undefined : navigator.locks)
    .catch(() => undefined)
    .finally(() => {
      running = null;
    });
  return running;
}

/**
 * The indexing that follows this page's sync: a saved row is embedded once it has been quiet for a
 * while (one embed at a time, a burst goes to catch-up), and a catch-up pass runs whenever the app
 * becomes open (start, unlock) or comes back online. Returns what stops it all.
 */
export function startAiIndexing(): () => void {
  const begin = () => void startCatchup();
  const queue = createEmbedQueue(
    (table, id) => (ready() ? aiEmbed(table === 'notes' ? 'note' : 'doc', id) : Promise.resolve()),
    begin,
  );
  const scheduler = createEmbedScheduler(unlessKeptOut(readRow, queue.add), EMBED_DELAY_MS);
  const cancel = () => {
    scheduler.cancel();
    queue.clear();
  };
  const stopSaved = onRowSaved(scheduler.push);
  const stopLeave = onLeaveOpen(cancel);
  const stopOpen = onEnterOpen(begin);
  window.addEventListener('online', begin);
  if (lockState().phase === 'open') begin();
  return () => {
    stopOpen();
    cancel();
    stopSaved();
    stopLeave();
    window.removeEventListener('online', begin);
  };
}
