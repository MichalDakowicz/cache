import { ApiError } from '../src/request';
import type { ServerRow, ViewRow } from '../src/sync/types';
import type { ImageBlobStore, ImageBytes, PendingImage } from '../src/images/blobStore';
import type { ImageParts } from '../src/images/deps';
import type { ImageStorage } from '../src/images/storage';
import { createImageStatuses } from '../src/images/status';

export const OWNER = 'owner-uid';
export const bytes = (n: number, mime = 'image/webp'): ImageBytes => ({
  bytes: new Uint8Array(n),
  mime,
});

export function fakeBlobs(): ImageBlobStore & { files: Map<string, ImageBytes> } {
  const files = new Map<string, ImageBytes>();
  const pending = new Map<string, PendingImage>();
  return {
    files,
    put: async (id, kind, data) => void files.set(`${id}/${kind}`, data),
    get: async (id, kind) => files.get(`${id}/${kind}`) ?? null,
    has: async (id, kind) => files.has(`${id}/${kind}`),
    ids: async (kind) =>
      [...files.keys()].filter((k) => k.endsWith(`/${kind}`)).map((k) => k.split('/')[0] as string),
    delete: async (id) => {
      files.delete(`${id}/display`);
      files.delete(`${id}/original`);
      pending.delete(id);
    },
    deleteKind: async (id, kind) => void files.delete(`${id}/${kind}`),
    putPending: async (p) => void pending.set(p.id, p),
    listPending: async () => [...pending.values()],
    deletePending: async (id) => void pending.delete(id),
  };
}

export function fakeStorage() {
  const files = new Map<string, Uint8Array>();
  const log: string[] = [];
  let fail: (() => unknown) | null = null;
  const storage: ImageStorage = {
    async upload(path, data) {
      log.push(`up ${path}`);
      if (fail) throw fail();
      files.set(path, data);
    },
    async download(path) {
      log.push(`down ${path}`);
      if (fail) throw fail();
      const f = files.get(path);
      if (!f) throw new ApiError('Object not found', 400, '404');
      return f;
    },
    async remove(paths) {
      log.push(`rm ${paths.join(',')}`);
      for (const p of paths) files.delete(p);
    },
  };
  return {
    storage,
    files,
    log,
    failWith: (f: (() => unknown) | null) => {
      fail = f;
    },
  };
}

export function fakeEngine() {
  const rows = new Map<string, ViewRow>();
  const listeners = new Set<() => void>();
  const state = { offline: false, pulledOnce: true };
  /** Notes and docs in the copy, by id: what an image's parent is looked up in. */
  const parents = new Set(['n1']);
  const view = (r: ServerRow, pending = false): ViewRow => ({
    ...r,
    pending,
    base: null,
    snapshot: null,
  });
  return {
    state,
    rows,
    parents,
    seed: (r: ServerRow & Record<string, unknown>) => rows.set(r.id, view(r)),
    notify: () => listeners.forEach((fn) => fn()),
    engine: {
      subscribe: (fn: () => void) => {
        listeners.add(fn);
        return () => void listeners.delete(fn);
      },
      status: () => ({
        offline: state.offline,
        pending: 0,
        failing: false,
        refused: 0,
        conflicts: 0,
        lastSyncedAt: null,
        pulledOnce: state.pulledOnce,
      }),
      rows: async () => [...rows.values()],
      row: async (table: string, id: string) =>
        table === 'images'
          ? (rows.get(id) ?? null)
          : parents.has(id)
            ? view({ id, updated_at: 'u' })
            : null,
      create: async (_table: string, patch: Record<string, unknown>, id?: string) => {
        const r = view({ ...patch, id: id ?? 'x', updated_at: 'now' }, true);
        rows.set(r.id, r);
        return r;
      },
    } satisfies ImageParts['engine'],
  };
}

export function parts(over: Partial<ImageParts> = {}) {
  const blobs = fakeBlobs();
  const store = fakeStorage();
  const eng = fakeEngine();
  const p: ImageParts = {
    blobs,
    storage: store.storage,
    engine: eng.engine,
    ownerId: async () => OWNER,
    statuses: createImageStatuses(),
    backoff: [1],
    ...over,
  };
  return { p, blobs, store, eng };
}
