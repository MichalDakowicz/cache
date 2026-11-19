import type { KeepZipResult } from '@cache/core';

export interface KeepRead {
  result: Promise<KeepZipResult>;
  /** Stops the read; `result` then settles as unreadable. */
  cancel: () => void;
}

export function readKeepFile(file: File): KeepRead {
  const worker = new Worker(new URL('./keepWorker.ts', import.meta.url), { type: 'module' });
  let settle: (r: KeepZipResult) => void = () => undefined;
  const result = new Promise<KeepZipResult>((resolve) => {
    settle = resolve;
  }).finally(() => worker.terminate());
  worker.onmessage = (e: MessageEvent<KeepZipResult>) => settle(e.data);
  worker.onerror = () => settle({ kind: 'unreadable' });
  worker.postMessage(file);
  return { result, cancel: () => settle({ kind: 'unreadable' }) };
}
