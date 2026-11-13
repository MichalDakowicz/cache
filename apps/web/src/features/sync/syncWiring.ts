import { subscribeDocs, subscribeNotes, subscribeTags, type RowRef } from '@cache/core';
import { startAiIndexing } from '../ai/aiIndexing';
import { startOwnVectors } from '../ai/ownVectors';
import { toastSaveFailure } from '../notes/saveToast';
import { createChangeBatcher } from './changeBatcher';
import { capFirstPull, settleFirstPull } from './firstPull';
import type { Instance } from './localCopy';
import { newlyRefused } from './parked';
import { createTagEvents } from './tagEvents';
import { copyTexts, currentTexts } from './copyText';

const CHANGE_DELAY = 100;
const FIRST_PULL_CAP = 10_000;
const TAG_PULL_DELAY = 1000;

/**
 * Tells the owner once per op when the server refused a queued text write for good, and lets the
 * words be copied from the toast.
 */
function watchRefused({ engine, store }: Instance): () => void {
  const seen = new Set<number>();
  return engine.subscribe(() => {
    if (!engine.status().failing) {
      // nothing is refused now, so a refusal that comes back is a new one
      seen.clear();
      return;
    }
    void store.getQueue().then((queue) => {
      const fresh = newlyRefused(queue, seen);
      if (!fresh.length) return;
      const rows = new Map<string, RowRef>(fresh.map((op) => [`${op.table}:${op.id}`, op]));
      const copy = () =>
        void currentTexts(engine, [...rows.values()]).then(copyTexts, () => undefined);
      toastSaveFailure('permanent', copy);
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

  const tags = createTagEvents(
    (table, change) => changes.push(table, change),
    () => void engine.pull().catch(() => undefined),
    TAG_PULL_DELAY,
  );

  onLine();
  engine.start();
  const capTimer = setTimeout(capFirstPull, FIRST_PULL_CAP);
  window.addEventListener('online', onLine);
  window.addEventListener('offline', onLine);
  document.addEventListener('visibilitychange', onVisible);
  const stops = [watchRefused(inst), startAiIndexing(), startOwnVectors(engine)];
  try {
    stops.push(
      subscribeNotes((change) => changes.push('notes', change)),
      subscribeDocs((change) => changes.push('docs', change)),
      subscribeTags(tags.handle),
    );
  } catch {
    // no live updates; the pull on return and the retry still keep the copy fresh
  }
  return () => {
    engine.stop();
    changes.cancel();
    tags.cancel();
    clearTimeout(capTimer);
    window.removeEventListener('online', onLine);
    window.removeEventListener('offline', onLine);
    document.removeEventListener('visibilitychange', onVisible);
    stops.forEach((stop) => stop());
  };
}
