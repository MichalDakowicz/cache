import type { SyncEngine } from '../sync/engineTypes';
import type { ImageBlobStore } from './blobStore';
import type { ImageStatuses } from './status';
import type { ImageStorage } from './storage';

export interface ImageDeps {
  blobs: ImageBlobStore;
  storage: ImageStorage;
  /** Image rows (and their parents), their creates, and when the connection is back. */
  engine: Pick<SyncEngine, 'subscribe' | 'status' | 'rows' | 'row' | 'create'>;
  /** The signed-in owner's id, the first folder of every path; null when signed out. */
  ownerId: () => Promise<string | null>;
  /** Waits between failed uploads, in ms; the last step repeats. */
  backoff?: number[];
}

export interface ImageParts extends ImageDeps {
  statuses: ImageStatuses;
}
