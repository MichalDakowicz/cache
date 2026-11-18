import { randomToken } from '../randomToken';
import { applyRemoteChange } from './applyChange';
import type { NewOp } from './coalesce';
import { createWrites } from './engineWrites';
import { createLastOwn } from './lastOwn';
import { stampOffline } from './offlineStamp';
import { pullAll } from './pull';
import { pushQueue, type PushOutcome } from './push';
import { rowRefs } from './rowRefs';
import { resolveConflict } from './resolve';
import { computeStatus, createMutex, isNetworkError } from './status';
import { createSyncedAt } from './syncedAt';
import type { EngineDeps, SyncEngine } from './engineTypes';
import type { SyncStatus, SyncTable } from './types';
import { applyQueue } from './view';

type Mode = 'push' | 'push-pull' | 'pull-push';

const PUSH_DELAY_MS = 300;

export function createSyncEngine(deps: EngineDeps): SyncEngine {
  const { store, remote } = deps;
  const now = deps.now ?? (() => new Date());
  const lock = deps.lock ?? createMutex();
  const backoff = deps.backoff?.length ? deps.backoff : [2000, 5000, 10000, 30000];
  const listeners = new Set<() => void>();
  // the queue is shared by every tab of the device; this id tells whose typing an op is
  const origin = randomToken(8);
  const lastOwn = createLastOwn(store, origin, now);
  const syncedAt = createSyncedAt(store, now);

  let started = false;
  let busySeq: number | undefined;
  let forcedOffline = false;
  let reviveFailed = false;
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
    refused: 0,
    conflicts: 0,
    lastSyncedAt: null,
    pulledOnce: false,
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
      const [queue, conflicts, last, pulled] = await Promise.all([
        store.getQueue(),
        store.getConflicts(),
        syncedAt.read(),
        syncedAt.pulled(),
      ]);
      if (mine === generation) {
        cached = computeStatus(queue, conflicts.length, forcedOffline || networkDown, last, pulled);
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
      // once per start, right before the first push, so what the server refused earlier is tried again
      if (reviveFailed) {
        reviveFailed = false;
        await engine.retryFailed();
      }
      return await pushQueue({
        store,
        remote,
        now,
        setBusy: (seq) => {
          busySeq = seq;
        },
        onChange: () => changed(),
        onOwn: (who, table, id, base) => lastOwn.set(table, id, base, who),
      });
    } catch (e) {
      return failed(e);
    }
  };

  const doPull = async (): Promise<PushOutcome> => {
    try {
      await pullAll(store, remote);
      await syncedAt.markPulled();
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
      // a push-only round counts too, or "synced just now" would go stale while editing
      if (complete || r.touched) await syncedAt.mark();
    } else {
      networkDown = r.kind === 'offline';
      scheduleRetry();
      // after the retry is set: a save made meanwhile must see it and wait for it
      if (networkDown) await stampOffline(store).catch(() => undefined);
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
    const madeOffline = forcedOffline || networkDown;
    await store.enqueue({ ...op, origin, ...(madeOffline && { madeOffline }) }, { busySeq });
    await changed();
    schedulePush();
  }

  async function enqueueMany(ops: NewOp[]) {
    const madeOffline = forcedOffline || networkDown;
    await store.mutateQueue(() => ({
      append: ops.map((op) => ({ ...op, origin, ...(madeOffline && { madeOffline }) })),
    }));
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
      // housekeeping only: failing to prune just leaves old entries for the next start
      void lastOwn.prune().catch(() => undefined);
      reviveFailed = true;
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
    ...createWrites({
      store,
      now,
      lastOwn,
      enqueue,
      enqueueMany,
      changed,
      schedulePush,
      row: (table, id) => engine.row(table, id),
    }),
    conflicts: () => store.getConflicts(),
    async resolve(table, id, choice) {
      const body = await lock(() =>
        resolveConflict(store, table, id, choice, {
          origin,
          setBase: (base) => lastOwn.set(table, id, base),
        }),
      );
      await changed();
      schedulePush();
      return body;
    },
    async applyChange(table, change) {
      if (forcedOffline) return;
      await lock(async () => {
        try {
          await applyRemoteChange(store, remote, table, change);
          await syncedAt.mark();
        } catch {
          // the next full pull settles the row
        }
      });
      await changed(false);
    },
    unsynced: async () => (await store.getQueue()).length,
    refusedRows: async () => rowRefs(await store.getQueue(), (op) => op.state === 'parked-failed'),
    unsyncedRows: async () => rowRefs(await store.getQueue(), () => true),
    setOffline(offline) {
      forcedOffline = offline;
      if (offline) clearTimers();
      else {
        networkDown = false;
        failures = 0;
        if (started) void run('push-pull');
      }
      cached = { ...cached, offline: forcedOffline || networkDown };
      void changed(false);
    },
  };

  // a status read before this lands is the empty default; listeners attached meanwhile must hear it
  void refresh().then(notify);
  return engine;
}
