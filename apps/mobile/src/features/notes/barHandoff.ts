import { deleteCacheFile } from '../../native/cacheDir';
import { onForget } from '../sync/forgetHooks';
import type { PickDestination } from '../images/pickDestination';
import type { PickedImage } from '../images/types';
import { routeRecovered, type RecoveryBar } from './pickTarget';

let mounted: RecoveryBar | null = null;
const waiting: { picked: PickedImage[]; to: PickDestination }[] = [];
// signing out drops what still waits for a bar: the next sign-in must not get it
onForget(() => waiting.splice(0).forEach((w) => w.picked.forEach((p) => deleteCacheFile(p.uri))));

const route = (picked: PickedImage[], to: PickDestination) =>
  void routeRecovered(picked, to, mounted as RecoveryBar);

/** The capture bar on screen now; returns what takes it away. */
export function mountBar(bar: RecoveryBar): () => void {
  mounted = bar;
  waiting.splice(0).forEach((w) => route(w.picked, w.to));
  return () => {
    if (mounted === bar) mounted = null;
  };
}

/**
 * A pick whose bar is gone: Android relaunched the Activity under the camera, which mounts the
 * screens anew. It goes to the bar on screen, or to the next one.
 */
export function handToBar(picked: PickedImage[], to: PickDestination): void {
  if (mounted) route(picked, to);
  else waiting.push({ picked, to });
}
