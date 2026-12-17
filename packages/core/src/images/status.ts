/**
 * - local: saved on this device, not uploaded yet (waiting for the connection or its next try)
 * - uploading: being sent now
 * - failed: gave up after several tries; retryImage starts again
 * - ready: the display copy is on this device
 * - missing: not on this device (not downloaded yet, or the server has no such file)
 */
export type ImageStatus = 'local' | 'uploading' | 'failed' | 'ready' | 'missing';

export interface ImageStatuses {
  get(id: string): ImageStatus;
  set(id: string, status: ImageStatus | null): void;
  /** Called with the id whose status changed. */
  subscribe(fn: (id: string) => void): () => void;
}

export function createImageStatuses(): ImageStatuses {
  const map = new Map<string, ImageStatus>();
  const listeners = new Set<(id: string) => void>();
  return {
    get: (id) => map.get(id) ?? 'missing',
    set(id, status) {
      if ((map.get(id) ?? null) === status) return;
      if (status) map.set(id, status);
      else map.delete(id);
      for (const fn of [...listeners]) {
        try {
          fn(id);
        } catch {
          // a broken listener must not stop the others
        }
      }
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}
