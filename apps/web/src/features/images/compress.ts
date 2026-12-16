/** The display copy of a picture. */
export interface Compressed {
  bytes: Uint8Array;
  mime: string;
  width: number;
  height: number;
}

/** Null when this browser cannot read the file as a picture. */
export function compress(file: File): Promise<Compressed | null> {
  const worker = new Worker(new URL('./compressWorker.ts', import.meta.url), { type: 'module' });
  return new Promise<Compressed | null>((resolve) => {
    worker.onmessage = (e: MessageEvent<Compressed | null>) => resolve(e.data);
    worker.onerror = () => resolve(null);
    worker.postMessage(file);
  }).finally(() => worker.terminate());
}
