import { describe, expect, it, vi } from 'vitest';
import type { SyncConflict, SyncEngine } from '../sync/index';
import { watchConflicts } from './watchConflicts';

const conflict = { table: 'notes', id: 'n1' } as SyncConflict;

function fake(initial: SyncConflict[]) {
  let list = initial;
  let fire: () => void = () => undefined;
  const engine = {
    conflicts: vi.fn(async () => list),
    status: () => ({ conflicts: list.length }),
    subscribe: (fn: () => void) => {
      fire = fn;
      return () => undefined;
    },
  } as unknown as Pick<SyncEngine, 'conflicts' | 'status' | 'subscribe'>;
  return {
    engine,
    set: (next: SyncConflict[]) => {
      list = next;
      fire();
    },
  };
}

describe('watchConflicts', () => {
  it('reports the parked conflicts now and after every change', async () => {
    const f = fake([conflict]);
    const seen: number[] = [];
    watchConflicts(f.engine, (l) => seen.push(l.length));
    await vi.waitFor(() => expect(seen).toEqual([1]));
    f.set([]);
    await vi.waitFor(() => expect(seen).toEqual([1, 0]));
  });

  it('does not read the store while nothing is parked', async () => {
    const f = fake([]);
    watchConflicts(f.engine, () => undefined);
    await vi.waitFor(() => expect(f.engine.conflicts).toHaveBeenCalledTimes(1));
    f.set([]);
    f.set([]);
    expect(f.engine.conflicts).toHaveBeenCalledTimes(1);
    f.set([conflict]);
    await vi.waitFor(() => expect(f.engine.conflicts).toHaveBeenCalledTimes(2));
  });

  it('stops reporting once stopped', async () => {
    const f = fake([conflict]);
    const onList = vi.fn();
    const stop = watchConflicts(f.engine, onList);
    stop();
    await Promise.resolve();
    await Promise.resolve();
    expect(onList).not.toHaveBeenCalled();
  });
});
