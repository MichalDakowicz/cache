import {
  dropLocalVectors,
  onRowSaved,
  pruneVectors,
  readOwnOllama,
  runVectorSync,
  subscribeOwn,
  type SyncEngine,
} from '@cache/core';
import { lockState, onEnterOpen } from '../lock/lockStore';
import { onPulled } from '../sync/pulled';
import { refreshOwn, refreshReady, setSyncProgress } from './ownStatus';

/** The server embeds a saved note about 10 s later; this waits for that and some slack. */
export const AFTER_SAVE_MS = 30_000;
const AFTER_PULL_MS = 2000;
const PRUNE_MS = 1000;
const LOCK = 'cache-own-vectors';

const open = (): boolean => lockState().phase === 'open' && navigator.onLine;

/** A device with the setting off keeps no vectors, whatever turned it off or when. */
const dropIfOff = (): Promise<void> =>
  readOwnOllama().on ? Promise.resolve() : dropLocalVectors().catch(() => undefined);

async function pass(): Promise<void> {
  if (!readOwnOllama().on) return dropIfOff();
  if (!open()) return;
  const view = await refreshOwn();
  if (view.state !== 'ready') return;
  try {
    await runVectorSync({
      progress: (done, total) => setSyncProgress(done < total ? { done, total } : null),
    });
  } catch {
    // the server or the network is away: the next trigger tries again
  } finally {
    setSyncProgress(null);
  }
  await refreshReady();
}

/** One run per browser: another tab already syncing makes this a no-op. */
async function runOnce(): Promise<void> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) return pass();
  await locks.request(LOCK, { ifAvailable: true }, (lock) => (lock ? pass() : undefined));
}

let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;
let again = false;

/** Syncs the vectors after `delayMs`; triggers close together become one run. */
export function requestVectorSync(delayMs = 0): void {
  if (!readOwnOllama().on) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (running) {
      again = true;
      return;
    }
    running = runOnce()
      .catch(() => undefined)
      .finally(() => {
        running = null;
        if (again) {
          again = false;
          requestVectorSync(0);
        }
      });
  }, delayMs);
}

/**
 * Keeps this computer's vectors current while the page is open: on start and unlock, when the
 * browser comes back online, after a pull of notes and docs, shortly after a save, and when the
 * setting changes. Kept-out and trashed items lose theirs as soon as the copy shows it.
 */
export function startOwnVectors(engine: SyncEngine): () => void {
  let pruning: ReturnType<typeof setTimeout> | undefined;
  const stopEngine = engine.subscribe(() => {
    if (!readOwnOllama().on) return;
    clearTimeout(pruning);
    pruning = setTimeout(() => void pruneVectors().catch(() => undefined), PRUNE_MS);
  });
  const begin = () => requestVectorSync(0);
  const stops = [
    stopEngine,
    onRowSaved(() => requestVectorSync(AFTER_SAVE_MS)),
    onPulled(() => requestVectorSync(AFTER_PULL_MS)),
    onEnterOpen(begin),
    subscribeOwn(() => void refreshOwn().then(begin)),
  ];
  window.addEventListener('online', begin);
  void dropIfOff();
  if (lockState().phase === 'open') begin();
  return () => {
    clearTimeout(timer);
    clearTimeout(pruning);
    stops.forEach((stop) => stop());
    window.removeEventListener('online', begin);
  };
}
