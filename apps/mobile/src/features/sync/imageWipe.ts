import type { ImagePipeline } from '@cache/core';
import { clearImageTemp } from '../../native/cacheDir';
import { wipeImageBlobs } from '../../native/imageBlobs';

/** How long a wipe waits for image work (a download, a picture being written) to finish. */
const DRAIN_MS = 5000;
const TRIES = 10;
const RETRY_MS = 300;

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * After a sign-out: the stopped pipeline's jobs are let finish (each drops what it would write),
 * then every image file goes, pasted, picked and taken ones included. A file that will not go yet is tried again,
 * and the wipe stays pending (so no new copy starts) until it is gone or the tries run out.
 */
export async function wipeImagesAfter(
  pipe: ImagePipeline | null,
  wipe: () => boolean = () => wipeImageBlobs() && clearImageTemp(),
): Promise<void> {
  await Promise.race([pipe?.idle().catch(() => undefined), delay(DRAIN_MS)]);
  for (let i = 1; !wipe() && i < TRIES; i++) await delay(RETRY_MS);
}
