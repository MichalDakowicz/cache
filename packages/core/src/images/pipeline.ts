import type { ImageBytes } from './blobStore';
import type { ImageDeps } from './deps';
import { createDownloads } from './downloads';
import { imagePath } from './limits';
import { createImageStatuses, type ImageStatus } from './status';
import { createUploads, type NewImage } from './uploads';

export interface ImagePipeline {
  /** Keeps both copies on this device and queues the upload; resolves once they are stored. */
  addImage(img: NewImage): Promise<void>;
  imageStatus(id: string): ImageStatus;
  /** Called with the id whose status changed. */
  subscribe(fn: (id: string) => void): () => void;
  retryImage(id: string): void;
  /** The display copy on this device, or null. */
  display(id: string): Promise<ImageBytes | null>;
  /** The untouched original, from the server (or this device until it is uploaded); never kept. */
  fetchOriginal(id: string): Promise<ImageBytes | null>;
  /** The file name the image came with, or null. */
  originalName(id: string): Promise<string | null>;
  stop(): void;
  /** Resolves once no job of this pipeline still writes files (after `stop`, before a wipe). */
  idle(): Promise<void>;
}

/** Uploads new images and keeps every display copy here, driven by the sync engine's changes. */
export async function startImagePipeline(deps: ImageDeps): Promise<ImagePipeline> {
  const statuses = createImageStatuses();
  const parts = { ...deps, statuses };
  const uploads = createUploads(parts);
  const downloads = createDownloads(parts, uploads.has);
  await uploads.start();
  await downloads.start();
  // the engine's changes are pulls, pushes and coming back online
  const unsubscribe = deps.engine.subscribe(() => {
    if (deps.engine.status().offline) return;
    uploads.kick();
    downloads.kick();
  });

  return {
    addImage: uploads.add,
    imageStatus: statuses.get,
    subscribe: statuses.subscribe,
    retryImage: uploads.retry,
    display: (id) => deps.blobs.get(id, 'display'),
    async fetchOriginal(id) {
      const local = await deps.blobs.get(id, 'original');
      if (local) return local;
      const row = (await deps.engine.rows('images')).find((r) => r.id === id);
      const owner = await deps.ownerId();
      if (!row || !owner) return null;
      const mime = String(row.original_mime);
      return { bytes: await deps.storage.download(imagePath(owner, id, 'original', mime)), mime };
    },
    async originalName(id) {
      const row =
        (await deps.engine.rows('images')).find((r) => r.id === id) ??
        (await deps.blobs.listPending()).find((p) => p.id === id);
      const name = row && ('originalName' in row ? row.originalName : row.original_name);
      return typeof name === 'string' && name ? name : null;
    },
    stop() {
      unsubscribe();
      uploads.stop();
      downloads.stop();
    },
    idle: async () => {
      await Promise.all([uploads.idle(), downloads.idle()]);
    },
  };
}
