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

/** Read from the file's header where the browser can, so a huge picture is never decoded whole. */
const sizeOf = (file: File): Promise<Size | null> => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  return new Promise<Size | null>((resolve) => {
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = url;
  }).finally(() => URL.revokeObjectURL(url));
};

/** Null when this browser cannot read the file as a picture; rejects when it never answers. */
export function compress(file: File): Promise<Compressed | null> {
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let over = false;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('compress timed out')), COMPRESS_TIMEOUT_MS);
  });
  const made = sizeOf(file).then(
    (size) =>
      new Promise<Compressed | null>((resolve) => {
        if (over) return;
        worker = new Worker(new URL('./compressWorker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (e: MessageEvent<Compressed | null>) => resolve(e.data);
        worker.onerror = () => resolve(null);
        worker.postMessage({ file, size });
      }),
  );
  return Promise.race([made, late]).finally(() => {
    over = true;
    clearTimeout(timer);
    worker?.terminate();
  });
}
