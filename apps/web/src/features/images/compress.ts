/** The display copy of a picture. */
export interface Compressed {
  bytes: Uint8Array;
  mime: string;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export const COMPRESS_TIMEOUT_MS = 60_000;

/** Null when this browser cannot read the file as a picture; rejects when it never answers. */
export function compress(file: File): Promise<Compressed | null> {
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('compress timed out')), COMPRESS_TIMEOUT_MS);
  });
  const made = new Promise<Compressed | null>((resolve) => {
    worker = new Worker(new URL('./compressWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Compressed | null>) => resolve(e.data);
    worker.onerror = () => resolve(null);
    worker.postMessage({ file });
  });
  return Promise.race([made, late]).finally(() => {
    clearTimeout(timer);
    worker?.terminate();
  });
}
