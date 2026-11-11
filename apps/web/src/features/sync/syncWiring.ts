import { subscribeDocs, subscribeNotes } from '@cache/core';
import { toastSaveFailure } from '../notes/saveToast';
import { createChangeBatcher } from './changeBatcher';
import { settleFirstPull } from './firstPull';
import type { Instance } from './localCopy';
import { newlyRefused } from './parked';

const CHANGE_DELAY = 100;
const FIRST_PULL_CAP = 10_000;

/** Tells the owner once per op when the server refused a queued text write for good. */
function watchRefused({ engine, store }: Instance): () => void {
  const seen = new Set<number>();
  return engine.subscribe(() => {
    if (!engine.status().failing) return;
    void store.getQueue().then((queue) => {
      if (newlyRefused(queue, seen).length) toastSaveFailure('permanent');
    });
  });
}

/**
 * Starts the engine and everything that feeds it: the network coming and going, the tab coming
 * back, and one realtime row at a time. Returns what stops it all.
 */
export function wire(inst: Instance): () => void {
  const { engine } = inst;
  const onLine = () => {
    engine.setOffline(!navigator.onLine);
    if (!navigator.onLine) settleFirstPull(false);
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') void engine.syncNow();
  };
  const changes = createChangeBatcher((table, change) => {
    void engine.applyChange(table, change).catch(() => undefined);
  }, CHANGE_DELAY);

  onLine();
  engine.start();
  const capTimer = setTimeout(() => settleFirstPull(false), FIRST_PULL_CAP);
  window.addEventListener('online', onLine);
  window.addEventListener('offline', onLine);
  document.addEventListener('visibilitychange', onVisible);
  const stops = [watchRefused(inst)];
  try {
    stops.push(
      subscribeNotes((change) => changes.push('notes', change)),
      subscribeDocs((change) => changes.push('docs', change)),
    );
  } catch {
    // no live updates; the pull on return and the retry still keep the copy fresh
  }
  return () => {
    engine.stop();
    changes.cancel();
    clearTimeout(capTimer);
    window.removeEventListener('online', onLine);
    window.removeEventListener('offline', onLine);
    document.removeEventListener('visibilitychange', onVisible);
    stops.forEach((stop) => stop());
  };
}
