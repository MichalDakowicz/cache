import {
  openIdbImageBlobs,
  startImages,
  subscribeDocs,
  subscribeImages,
  subscribeNotes,
  subscribeTags,
  subscribeFolders,
  subscribeWorkspaces,
  createChangeBatcher,
  capFirstPull,
  settleFirstPull,
  createTagEvents,
  watchRefused,
} from '@cache/core';
import { startAiIndexing } from '../ai/aiIndexing';
import { startOwnVectors } from '../ai/ownVectors';
import { toastSaveFailure } from '../notes/saveToast';
import type { Instance } from './localCopy';
import { copyTexts, currentTexts } from './copyText';

const CHANGE_DELAY = 100;
const FIRST_PULL_CAP = 10_000;
const TAG_PULL_DELAY = 1000;

/** Tells the user once per refused op, and lets the words be copied from the toast. */
function watchRefusals({ engine, store }: Instance): () => void {
  return watchRefused({ engine, store }, (rows) => {
    const copy = () => void currentTexts(engine, rows).then(copyTexts, () => undefined);
    toastSaveFailure('permanent', copy);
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
  const changes = createChangeBatcher(
    (table, change) => {
      void engine.applyChange(table, change).catch(() => undefined);
    },
    CHANGE_DELAY,
    () => void engine.pull().catch(() => undefined),
  );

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
  const stops = [
    watchRefusals(inst),
    startAiIndexing(),
    startOwnVectors(engine),
    startImages(engine, () => openIdbImageBlobs()),
  ];
  try {
    stops.push(
      subscribeNotes((change) => changes.push('notes', change)),
      subscribeDocs((change) => changes.push('docs', change)),
      subscribeWorkspaces((change) => changes.push('workspaces', change)),
      subscribeFolders((change) => changes.push('folders', change)),
      subscribeImages((change) => changes.push('images', change)),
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
