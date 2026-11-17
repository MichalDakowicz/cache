import type { Query, SqlDriver } from './driver';

export const closedError = (): Error => new Error('The local copy is closed');

/**
 * Every statement of the copy goes through here, one step at a time, so nothing can interleave
 * between a read and the write that depends on it. A write is one transaction. Once the runner is
 * retired (closed or wiped) it takes no more work, and a transaction that began earlier is rolled
 * back instead of committed: a write that outlives a wipe lands nowhere.
 */
export interface Runner {
  read<T>(step: (db: Query) => Promise<T>): Promise<T>;
  write<T>(step: (db: Query) => Promise<T>): Promise<T>;
  /** Refuses new work now, waits for the running step, runs `last` (in a transaction), closes. */
  retire(last?: (db: Query) => Promise<void>): Promise<void>;
}

export function createRunner(driver: SqlDriver): Runner {
  let dead = false;
  let retired: Promise<void> | null = null;
  let tail: Promise<unknown> = Promise.resolve();

  const exclusive = <T>(job: () => Promise<T>): Promise<T> => {
    const next = tail.then(job, job);
    tail = next.catch(() => undefined);
    return next;
  };

  const inTransaction = async <T>(step: (db: Query) => Promise<T>, final: boolean): Promise<T> => {
    await driver.exec('BEGIN IMMEDIATE');
    try {
      const out = await step(driver);
      if (dead && !final) throw closedError();
      await driver.exec('COMMIT');
      return out;
    } catch (e) {
      await driver.exec('ROLLBACK').catch(() => undefined);
      throw e;
    }
  };

  return {
    read: (step) => {
      if (dead) return Promise.reject(closedError());
      return exclusive(async () => {
        if (dead) throw closedError();
        return step(driver);
      });
    },
    write: (step) => {
      if (dead) return Promise.reject(closedError());
      return exclusive(async () => {
        if (dead) throw closedError();
        return inTransaction(step, false);
      });
    },
    retire: (last) => {
      dead = true;
      // a failure of the final step is for the call that asked for it; later calls just wait
      if (retired) return retired.catch(() => undefined);
      retired = exclusive(async () => {
        try {
          if (last) await inTransaction(last, true);
        } finally {
          await driver.close().catch(() => undefined);
        }
      });
      return retired;
    },
  };
}
