import { describe, expect, it, vi } from 'vitest';
import { createPickRecovery } from './pendingWait';

const noWait = () => Promise.resolve();
const state = (kept = true, picking = false) => ({
  kept: vi.fn(() => kept),
  picking: vi.fn(() => picking),
  forget: vi.fn(),
});

describe('recovering a pick after a kill', () => {
  it('asks once when no pick was open', async () => {
    const ask = vi.fn().mockResolvedValue([]);
    expect(await createPickRecovery(ask, state(false), noWait)()).toEqual([]);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('asks again while a pick is kept until the picture shows up', async () => {
    const ask = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValue(['x']);
    const pick = state();
    expect(await createPickRecovery(ask, pick, noWait)()).toEqual(['x']);
    expect(ask).toHaveBeenCalledTimes(3);
    expect(pick.forget).not.toHaveBeenCalled();
  });

  it('forgets the destination after a bounded wait brought nothing', async () => {
    const ask = vi.fn().mockResolvedValue([]);
    const pick = state();
    expect(await createPickRecovery(ask, pick, noWait)()).toEqual([]);
    expect(ask).toHaveBeenCalledTimes(12);
    expect(pick.forget).toHaveBeenCalledTimes(1);
  });

  it('keeps the destination of a pick that is open now', async () => {
    const ask = vi.fn().mockResolvedValue([]);
    const pick = state(true, true);
    await createPickRecovery(ask, pick, noWait)();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(pick.forget).not.toHaveBeenCalled();
  });

  it('a second call while one runs neither asks nor forgets', async () => {
    let answer: (got: string[]) => void = () => undefined;
    const ask = vi.fn(() => new Promise<string[]>((r) => (answer = r)));
    const pick = state();
    const recover = createPickRecovery(ask, pick, noWait);
    const first = recover();
    expect(await recover()).toEqual([]);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(pick.forget).not.toHaveBeenCalled();
    answer(['x']);
    expect(await first).toEqual(['x']);
  });
});
