import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PullEvent } from '@cache/core';

const events: { list: PullEvent[] } = { list: [] };
vi.mock('@cache/core', () => ({
  pullStream: async function* () {
    for (const e of events.list) yield e;
  },
  aiModels: () => Promise.resolve({ reachable: true, models: [] }),
}));

import { FAILED_MS, onPullDone, pullView, resetPull, startPull } from './usePull';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  resetPull();
  vi.useRealTimers();
});

describe('pulling a model', () => {
  it('shows progress, then hands over the name when it is done', async () => {
    events.list = [{ t: 'progress', pct: 42 }, { t: 'done' }];
    const done = vi.fn();
    onPullDone(done);
    startPull('llama3.2:3b');
    expect(pullView()).toEqual({ t: 'pulling', name: 'llama3.2:3b', pct: 0 });
    await vi.runAllTimersAsync();
    expect(done).toHaveBeenCalledWith('llama3.2:3b');
    expect(pullView()).toBeNull();
  });

  it('shows the failure for a few seconds, then lets go', async () => {
    events.list = [{ t: 'error', code: 'not_found' }];
    startPull('nope');
    await vi.advanceTimersByTimeAsync(10);
    expect(pullView()).toEqual({ t: 'failed', name: 'nope' });
    await vi.advanceTimersByTimeAsync(FAILED_MS);
    expect(pullView()).toBeNull();
  });
});
