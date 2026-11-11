import { randomUuid } from '../randomToken';
import { withDerived } from './content';
import type { NewOp } from './coalesce';
import { pullAll } from './pull';
import { pushQueue, type PushOutcome } from './push';
import { resolveConflict } from './resolve';
import { computeStatus, createMutex, isNetworkError } from './status';
import type { EngineDeps, SyncEngine } from './engineTypes';
import type { SyncStatus, SyncTable } from './types';
import { applyQueue } from './view';

type Mode = 'push' | 'push-pull' | 'pull-push';

const PUSH_DELAY_MS = 300;
const LAST_SYNCED = 'lastSyncedAt';

export function createSyncEngine(deps: EngineDeps): SyncEngine {
  const { store, remote } = deps;
  const now = deps.now ?? (() => new Date());
  const lock = deps.lock ?? createMutex();
  const backoff = deps.backoff?.length ? deps.backoff : [2000, 5000, 10000, 30000];
  const listeners = new Set<() => void>();

  let started = false;
  let busySeq: number | undefined;
  let forcedOffline = false;
  let networkDown = false;
  let failures = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let pushTimer: ReturnType<typeof setTimeout> | undefined;
  let unlisten: (() => void) | undefined;
  let inflight: Promise<void> | null = null;
  let rerun: Mode | null = null;
  let generation = 0;
  let cached: SyncStatus = {
    offline: false,
    pending: 0,
    failing: false,
    conflicts: 0,
    lastSyncedAt: null,
  };

  const notify = () => {
    for (const fn of [...listeners]) {
      try {
        fn();
      } catch {
        // a broken listener must not stop the others
      }
    }
  };

  async function refresh() {
    const mine = ++generation;
    try {
      const [queue, conflicts, last] = await Promise.all([
        store.getQueue(),
        store.getConflicts(),
        store.getMeta<string>(LAST_SYNCED),
      ]);
      if (mine === generation) {
        cached = computeStatus(queue, conflicts.length, forcedOffline || networkDown, last ?? null);
      }
    } catch {
      // the store is unreadable right now; the previous status stays
    }
  }

  async function changed(local = true) {
    await refresh();
    notify();
    if (local) deps.broadcast?.post();
  }

  function clearTimers() {
    clearTimeout(retryTimer);
    clearTimeout(pushTimer);
    retryTimer = undefined;
    pushTimer = undefined;
  }

  function scheduleRetry() {
    if (!started) return;
    clearTimeout(retryTimer);
    const delay = backoff[Math.min(failures, backoff.length - 1)] ?? 30000;
    failures++;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      void run('push-pull');
    }, delay);
  }

  function schedulePush() {
    if (!started || forcedOffline || retryTimer) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = undefined;
      void run('push');
    }, PUSH_DELAY_MS);
  }

  const failed = (e: unknown): PushOutcome =>
    isNetworkError(e) ? { kind: 'offline' } : { kind: 'retry' };

  const doPush = async (): Promise<PushOutcome> => {
    try {
      return await pushQueue({
        store,
        remote,
        now,
        setBusy: (seq) => {
          busySeq = seq;
        },
        onChange: () => void changed(),
      });
    } catch (e) {
      return failed(e);
    }
  };

  const doPull = async (): Promise<PushOutcome> => {
    try {
      await pullAll(store, remote);
      return { kind: 'ok', touched: true };
    } catch (e) {
      return failed(e);
    }
  };

  async function conclude(r: PushOutcome, complete: boolean) {
    if (r.kind === 'ok') {
      if (r.touched) {
        networkDown = false;
        failures = 0;
        clearTimeout(retryTimer);
        retryTimer = undefined;
      }
      if (complete && !(await store.getQueue()).some((o) => !o.state)) {
        await store.setMeta(LAST_SYNCED, now().toISOString());
      }
    } else {
      networkDown = r.kind === 'offline';
      scheduleRetry();
    }
    await changed();
  }

  async function cycle(mode: Mode) {
    if (forcedOffline) return;
    await lock(async () => {
      const [first, second] = mode === 'pull-push' ? [doPull, doPush] : [doPush, doPull];
      let r = await first();
      if (r.kind === 'ok' && mode !== 'push') {
        const next = await second();
        r = next.kind === 'ok' ? { kind: 'ok', touched: r.touched || next.touched } : next;
      }
      await conclude(r, mode !== 'push');
    });
  }

  /** One cycle at a time; requests that arrive meanwhile trigger exactly one more afterwards. */
  function run(mode: Mode): Promise<void> {
    if (inflight) {
      if (rerun !== 'push-pull') rerun = mode === 'push' ? (rerun ?? mode) : mode;
      return inflight;
    }
    inflight = (async () => {
      let next: Mode | null = mode;
      while (next) {
        rerun = null;
        try {
          await cycle(next);
        } catch {
          // store failures surface through status; the loop must still settle
        }
        next = rerun;
      }
    })().finally(() => {
      inflight = null;
    });
    return inflight;
  }

  async function enqueue(op: NewOp) {
    await store.enqueue(op, { busySeq });
    await changed();
    schedulePush();
  }

  const view = async (table: SyncTable) =>
    applyQueue(await store.getRows(table), await store.getQueue(), table);

  const engine: SyncEngine = {
    start() {
      started = true;
      unlisten ??= deps.broadcast?.listen(() => void changed(false));
      void refresh().then(notify);
      void run('pull-push');
    },
    stop() {
      started = false;
      clearTimers();
      unlisten?.();
      unlisten = undefined;
    },
    syncNow: () => run('push-pull'),
    async pull() {
      if (forcedOffline) return;
      await lock(async () => conclude(await doPull(), false));
    },
    rows: view,
    async row(table, id) {
      return (await view(table)).find((r) => r.id === id) ?? null;
    },
    status: () => cached,
    subscribe(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    async create(table, patch, id = randomUuid()) {
      await enqueue({
        table,
        id,
        kind: 'create',
        patch: withDerived(table, patch, true),
        baseUpdatedAt: null,
        baseBody: null,
        at: now().toISOString(),
      });
      const created = await engine.row(table, id);
      if (!created) throw new Error('The new row is missing from the local copy');
      return created;
    },
    async update(table, id, patch) {
      const snap = await store.getRow(table, id);
      const withBody = typeof patch.body === 'string';
      await enqueue({
        table,
        id,
        kind: 'update',
        patch: withDerived(table, patch, false),
        baseUpdatedAt: snap?.updated_at ?? null,
        baseBody: withBody && typeof snap?.body === 'string' ? snap.body : null,
        at: now().toISOString(),
      });
    },
    async remove(table, id) {
      const snap = await store.getRow(table, id);
      await enqueue({
        table,
        id,
        kind: 'delete',
        patch: {},
        baseUpdatedAt: snap?.updated_at ?? null,
        baseBody: null,
        at: now().toISOString(),
      });
      // a deleted row has nothing left to resolve
      for (const op of await store.getQueue()) {
        if (op.table === table && op.id === id && op.state) await store.removeOp(op.seq);
      }
      await store.removeConflict(table, id);
      await changed();
    },
    conflicts: () => store.getConflicts(),
    async resolve(table, id, choice) {
      await resolveConflict(store, table, id, choice);
      await changed();
      schedulePush();
    },
    unsynced: async () => (await store.getQueue()).length,
    setOffline(offline) {
      forcedOffline = offline;
      if (offline) clearTimers();
      else {
        networkDown = false;
        failures = 0;
        if (started) void run('push-pull');
      }
      void changed(false);
    },
  };

  void refresh();
  return engine;
}
