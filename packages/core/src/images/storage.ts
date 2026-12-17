import { getClient } from '../auth';
import { ApiError } from '../request';

/** The `images` bucket. Errors are ApiErrors: status 0 = never reached the server. */
export interface ImageStorage {
  /** Never overwrites; a file already there counts as uploaded (a retry after a lost answer). */
  upload(path: string, bytes: Uint8Array, mime: string): Promise<void>;
  download(path: string): Promise<Uint8Array>;
  remove(paths: string[]): Promise<void>;
}

interface StorageFailure {
  message: string;
  status?: number | undefined;
  statusCode?: string | undefined;
}

const asApiError = (e: StorageFailure): ApiError => {
  const status = e.status ?? Number(e.statusCode ?? 0);
  return new ApiError(e.message, Number.isFinite(status) ? status : 0, e.statusCode ?? '');
};

const isDuplicate = (e: StorageFailure): boolean =>
  e.status === 409 || e.statusCode === '409' || /already exists|duplicate/i.test(e.message);

/** A downloaded file's bytes. React Native's Blob has no `arrayBuffer()`: there a FileReader reads it. */
async function blobBytes(blob: Blob): Promise<Uint8Array> {
  if ('arrayBuffer' in blob) return new Uint8Array(await blob.arrayBuffer());
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('The download could not be read'));
    reader.readAsArrayBuffer(blob);
  });
}

export function createSupabaseImageStorage(): ImageStorage {
  const bucket = () => getClient().storage.from('images');
  return {
    async upload(path, bytes, mime) {
      const { error } = await bucket().upload(path, bytes, { contentType: mime, upsert: false });
      if (error && !isDuplicate(error)) throw asApiError(error);
    },
    async download(path) {
      const { data, error } = await bucket().download(path);
      if (error) throw asApiError(error);
      return blobBytes(data);
    },
    async remove(paths) {
      if (!paths.length) return;
      const { error } = await bucket().remove(paths);
      if (error) throw asApiError(error);
    },
  };
}
