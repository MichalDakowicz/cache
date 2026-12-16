import { getClient } from '../auth';
import type { ImageBlobStore } from './blobStore';
import type { ImageDeps } from './deps';
import { startImagePipeline, type ImagePipeline } from './pipeline';
import { createSupabaseImageStorage } from './storage';

let current: ImagePipeline | null = null;

/** The running pipeline of this app (addImage, statuses, files), or null before it is up. */
export const imagePipeline = (): ImagePipeline | null => current;

const readyListeners = new Set<(p: ImagePipeline) => void>();

/** Calls `fn` with every pipeline that comes up, at once if one is running. */
export function onImagePipeline(fn: (p: ImagePipeline) => void): () => void {
  readyListeners.add(fn);
  if (current) fn(current);
  return () => void readyListeners.delete(fn);
}

const ownerId = async (): Promise<string | null> =>
  (await getClient().auth.getSession()).data.session?.user.id ?? null;

/**
 * Starts uploads and display downloads for this app's engine once its file store is open.
 * Returns what stops it; a store that cannot open leaves images off until the next start.
 */
export function startImages(
  engine: ImageDeps['engine'],
  openBlobs: () => Promise<ImageBlobStore>,
): () => void {
  let stopped = false;
  let pipe: ImagePipeline | null = null;
  void openBlobs()
    .then((blobs) =>
      startImagePipeline({ engine, blobs, storage: createSupabaseImageStorage(), ownerId }),
    )
    .then((p) => {
      if (stopped) return p.stop();
      pipe = p;
      current = p;
      for (const fn of [...readyListeners]) fn(p);
    })
    .catch(() => undefined);
  return () => {
    stopped = true;
    pipe?.stop();
    if (current === pipe) current = null;
  };
}
