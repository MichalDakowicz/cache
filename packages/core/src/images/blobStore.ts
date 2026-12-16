import type { ImageKind } from './limits';

export interface ImageBytes {
  bytes: Uint8Array;
  mime: string;
}

/** A new image kept on this device until its files and row are on the server. */
export interface PendingImage {
  id: string;
  parent: { kind: 'note' | 'doc'; id: string };
  /** The display copy. */
  mime: string;
  width: number | null;
  height: number | null;
  bytes: number;
  originalMime: string;
  originalBytes: number;
  originalName: string | null;
  /** Files up and the row queued: kept until the server takes the row or refuses it for good. */
  sent?: boolean;
}

/**
 * Image files on this device: every display copy, and an original only until it is uploaded.
 * Web: IndexedDB (idbBlobs.ts). Phone: its own adapter on the file system.
 */
export interface ImageBlobStore {
  put(id: string, kind: ImageKind, data: ImageBytes): Promise<void>;
  get(id: string, kind: ImageKind): Promise<ImageBytes | null>;
  has(id: string, kind: ImageKind): Promise<boolean>;
  /** Ids that have a file of this kind. */
  ids(kind: ImageKind): Promise<string[]>;
  /** Both files and the pending record. */
  delete(id: string): Promise<void>;
  deleteKind(id: string, kind: ImageKind): Promise<void>;
  putPending(p: PendingImage): Promise<void>;
  listPending(): Promise<PendingImage[]>;
  deletePending(id: string): Promise<void>;
}
