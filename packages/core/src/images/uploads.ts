import { ApiError } from '../request';
import { isNetworkError } from '../sync/status';
import type { ImageBytes, PendingImage } from './blobStore';
import type { ImageParts } from './deps';
import { imagePath } from './limits';

/** After this many failed tries an image is 'failed' until retryImage. */
export const MAX_UPLOAD_ATTEMPTS = 5;
const BACKOFF = [2000, 5000, 10000, 30000];

/** A new image as the app hands it over: already compressed, both copies in memory. */
export interface NewImage extends Omit<
  PendingImage,
  'mime' | 'bytes' | 'originalMime' | 'originalBytes'
> {
  display: ImageBytes;
  original: ImageBytes;
}

const rowOf = (p: PendingImage) => ({
  note_id: p.parent.kind === 'note' ? p.parent.id : null,
  doc_id: p.parent.kind === 'doc' ? p.parent.id : null,
  mime: p.mime,
  width: p.width,
  height: p.height,
  bytes: p.bytes,
  original_mime: p.originalMime,
  original_bytes: p.originalBytes,
  original_name: p.originalName,
});

/**
 * New images: kept on this device first, then sent in order (original, display copy, row through
 * the sync queue) whenever the engine is online, with backoff between failed tries.
 */
export function createUploads(d: ImageParts) {
  const backoff = d.backoff?.length ? d.backoff : BACKOFF;
  const pending = new Map<string, PendingImage>();
  /** Sent, waiting for the server to take or refuse the row. */
  const sent = new Map<string, PendingImage>();
  const attempts = new Map<string, number>();
  /** Date.now() before which a failed image is not tried again. */
  const notBefore = new Map<string, number>();
  let running: Promise<void> | null = null;
  let again = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let stopped = true;
  /** Images being written to this device by `add`: a clean stop waits for them. */
  const adding = new Set<Promise<void>>();
  const live = () => {
    if (stopped) throw new Error('Images are stopped');
  };

  const failed = (id: string) => (attempts.get(id) ?? 0) >= MAX_UPLOAD_ATTEMPTS;

  async function send(p: PendingImage) {
    const owner = await d.ownerId();
    if (!owner) throw new ApiError('Signed out', 0, '');
    const [original, display] = await Promise.all([
      d.blobs.get(p.id, 'original'),
      d.blobs.get(p.id, 'display'),
    ]);
    if (!original || !display) throw new ApiError('The image is gone from this device', 410, '');
    await d.storage.upload(
      imagePath(owner, p.id, 'original', p.originalMime),
      original.bytes,
      p.originalMime,
    );
    await d.storage.upload(imagePath(owner, p.id, 'display', p.mime), display.bytes, p.mime);
    await d.engine.create('images', rowOf(p), p.id);
    // the record goes first: a pending image without its original would never upload again
    const queued = { ...p, sent: true };
    await d.blobs.putPending(queued);
    sent.set(p.id, queued);
    await d.blobs.deleteKind(p.id, 'original');
  }

  /** Its files off the server and this device: the row will never be there to find them by. */
  async function discard(p: PendingImage) {
    const owner = await d.ownerId();
    if (!owner) return false;
    await d.storage.remove([
      imagePath(owner, p.id, 'original', p.originalMime),
      imagePath(owner, p.id, 'display', p.mime),
    ]);
    await d.blobs.delete(p.id);
    pending.delete(p.id);
    sent.delete(p.id);
    d.statuses.set(p.id, null);
    return true;
  }

  // Only after a full pull does "not in the copy" mean "not on the server".
  const known = () => d.engine.status().pulledOnce;

  /** The parent was deleted before the image went (an unsent note deleted, or deleted elsewhere). */
  async function orphaned(p: PendingImage) {
    if (!known()) return false;
    return !(await d.engine.row(p.parent.kind === 'note' ? 'notes' : 'docs', p.parent.id));
  }

  /** Sent rows the server took are done; rows it refused for good (dropped from the queue) take their files. */
  async function settleSent() {
    if (!known()) return;
    for (const p of [...sent.values()]) {
      const row = await d.engine.row('images', p.id);
      if (row?.pending) continue;
      try {
        if (row) {
          await d.blobs.deletePending(p.id);
          sent.delete(p.id);
        } else {
          await discard(p);
        }
      } catch {
        // tried again on the next change
      }
    }
  }

  function schedule(id: string) {
    const n = attempts.get(id) ?? 1;
    const wait = backoff[Math.min(n - 1, backoff.length - 1)] ?? 30000;
    notBefore.set(id, Date.now() + wait);
    const t = setTimeout(() => {
      timers.delete(t);
      // timers can fire a hair before Date.now() reaches the mark
      notBefore.delete(id);
      kick();
    }, wait);
    timers.add(t);
  }

  async function drain() {
    if (!d.engine.status().offline) await settleSent();
    for (const p of [...pending.values()]) {
      if (stopped || d.engine.status().offline) return;
      if (failed(p.id) || (notBefore.get(p.id) ?? 0) > Date.now()) continue;
      d.statuses.set(p.id, 'uploading');
      try {
        if (await orphaned(p)) {
          // an earlier try may have sent files already
          if (await discard(p)) continue;
          throw new ApiError('Signed out', 0, '');
        }
        await send(p);
        pending.delete(p.id);
        attempts.delete(p.id);
        notBefore.delete(p.id);
        d.statuses.set(p.id, 'ready');
      } catch (e) {
        if (isNetworkError(e)) {
          // the engine says when it is back online
          d.statuses.set(p.id, 'local');
          return;
        }
        attempts.set(p.id, (attempts.get(p.id) ?? 0) + 1);
        d.statuses.set(p.id, failed(p.id) ? 'failed' : 'local');
        if (!failed(p.id)) schedule(p.id);
      }
    }
  }

  function kick() {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    running = (async () => {
      do {
        again = false;
        await drain();
      } while (again && !stopped);
    })().finally(() => {
      running = null;
      // a kick that came after the last round's check
      if (again) kick();
    });
  }

  return {
    async start() {
      stopped = false;
      for (const p of await d.blobs.listPending()) {
        if (p.sent) {
          sent.set(p.id, p);
          d.statuses.set(p.id, 'ready');
          continue;
        }
        pending.set(p.id, p);
        d.statuses.set(p.id, 'local');
      }
      kick();
    },
    stop() {
      stopped = true;
      for (const t of timers) clearTimeout(t);
      timers.clear();
    },
    kick,
    /** Still this queue's: being uploaded, or sent and waiting for the server's answer. */
    has: (id: string) => pending.has(id) || sent.has(id),
    /** Refused once stopped (signed out): nothing is written for a run that is over. */
    async add(img: NewImage) {
      live();
      const p: PendingImage = {
        id: img.id,
        parent: img.parent,
        mime: img.display.mime,
        width: img.width,
        height: img.height,
        bytes: img.display.bytes.byteLength,
        originalMime: img.original.mime,
        originalBytes: img.original.bytes.byteLength,
        originalName: img.originalName,
      };
      const job = (async () => {
        await d.blobs.put(p.id, 'original', img.original);
        live();
        await d.blobs.put(p.id, 'display', img.display);
        live();
        await d.blobs.putPending(p);
      })();
      adding.add(job);
      try {
        await job;
      } finally {
        adding.delete(job);
      }
      live();
      pending.set(p.id, p);
      d.statuses.set(p.id, 'local');
      kick();
    },
    retry(id: string) {
      if (!pending.has(id)) return;
      attempts.delete(id);
      notBefore.delete(id);
      d.statuses.set(id, 'local');
      kick();
    },
    /** Running work, for tests and a clean stop. */
    idle: async () => {
      while (running || adding.size) await (running ?? Promise.allSettled([...adding]));
    },
  };
}
