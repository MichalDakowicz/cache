import { ApiError } from '../request';
import { isNetworkError } from '../sync/status';
import type { ViewRow } from '../sync/types';
import type { ImageParts } from './deps';
import { imagePath } from './limits';

const CONCURRENCY = 2;

/** Some storage versions answer a missing object with 400 and a 'not_found' body. */
const isNotFound = (e: ApiError): boolean =>
  e.status === 404 || (e.status === 400 && /not.?found/i.test(`${e.code} ${e.message}`));

/**
 * Keeps every live image's display copy on this device: after each change of the copy, rows
 * without a file are fetched two at a time until the connection drops. Files of images that are
 * gone (or no longer on the server, once a full pull says so) are let go.
 */
export function createDownloads(d: ImageParts, isUploading: (id: string) => boolean) {
  const have = new Set<string>();
  /** Refused this session (no such file): not asked again until the next start. */
  const refused = new Set<string>();
  const queued = new Set<string>();
  let waiting: ViewRow[] = [];
  let active = 0;
  let stopped = true;

  function dropWaiting() {
    for (const r of waiting) queued.delete(r.id);
    waiting = [];
  }

  async function fetchOne(row: ViewRow) {
    const owner = await d.ownerId();
    if (!owner || stopped) return;
    const mime = String(row.mime);
    try {
      // uploaded from this device: the file is here already
      if (!(await d.blobs.has(row.id, 'display'))) {
        const bytes = await d.storage.download(imagePath(owner, row.id, 'display', mime));
        // stopped meanwhile (signed out): the copy it was for is gone, so is this file
        if (stopped) return;
        await d.blobs.put(row.id, 'display', { bytes, mime });
      }
      have.add(row.id);
      d.statuses.set(row.id, 'ready');
    } catch (e) {
      // offline: the rest waits for the next change of the copy
      if (isNetworkError(e)) dropWaiting();
      // no such file; anything else (signed out, expired token, server trouble) is tried again
      else if (e instanceof ApiError && isNotFound(e)) refused.add(row.id);
    }
  }

  function pump() {
    while (active < CONCURRENCY && waiting.length && !stopped && !d.engine.status().offline) {
      const row = waiting.shift() as ViewRow;
      active++;
      void fetchOne(row).finally(() => {
        active--;
        queued.delete(row.id);
        pump();
      });
    }
    if (d.engine.status().offline) dropWaiting();
  }

  async function scan() {
    // before the rows are read: an upload that ends meanwhile has its row in them, or is left out here
    const settled = [...have].filter((id) => !isUploading(id));
    const rows = await d.engine.rows('images');
    const live = new Set(rows.filter((r) => r.gone_at == null).map((r) => r.id));
    if (d.engine.status().pulledOnce) {
      for (const id of settled) {
        if (live.has(id)) continue;
        have.delete(id);
        await d.blobs.delete(id);
        d.statuses.set(id, null);
      }
    }
    for (const r of rows) {
      // a row still in the queue is not on the server yet
      if (!live.has(r.id) || r.pending || have.has(r.id) || queued.has(r.id)) continue;
      if (refused.has(r.id) || isUploading(r.id)) continue;
      queued.add(r.id);
      waiting.push(r);
    }
    pump();
  }

  let scanning: Promise<void> | null = null;
  let rescan = false;
  function kick() {
    if (stopped) return;
    if (scanning) {
      rescan = true;
      return;
    }
    scanning = (async () => {
      do {
        rescan = false;
        await scan().catch(() => undefined);
      } while (rescan && !stopped);
    })().finally(() => {
      scanning = null;
    });
  }

  return {
    async start() {
      stopped = false;
      for (const id of await d.blobs.ids('display')) {
        have.add(id);
        if (!isUploading(id)) d.statuses.set(id, 'ready');
      }
      kick();
    },
    stop() {
      stopped = true;
      dropWaiting();
    },
    kick,
    idle: async () => {
      while (scanning || active) await (scanning ?? new Promise((r) => setTimeout(r, 1)));
    },
  };
}
