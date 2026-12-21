import { describe, expect, it, vi } from 'vitest';
import { createPickRecovery } from './pendingWait';

const noWait = () => Promise.resolve();
const state = (kept = true, picking = false) => ({
  read: vi.fn((): string | null => (kept ? 'doc' : null)),
  picking: vi.fn(() => picking),
  forget: vi.fn(),
});

describe('recovering a pick after a kill', () => {
  it('asks once when no pick was open', async () => {
    const ask = vi.fn().mockResolvedValue([]);
    expect(await createPickRecovery(ask, state(false), noWait)()).toMatchObject({ got: [] });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('asks again while a pick is kept until the picture shows up', async () => {
    const ask = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValue(['x']);
    const pick = state();
    expect(await createPickRecovery(ask, pick, noWait)()).toEqual({ got: ['x'], to: 'doc' });
    expect(ask).toHaveBeenCalledTimes(3);
    expect(pick.forget).toHaveBeenCalledTimes(1);
  });

  it('forgets the destination after a bounded wait brought nothing', async () => {
    const ask = vi.fn().mockResolvedValue([]);
    const pick = state();
    expect(await createPickRecovery(ask, pick, noWait)()).toMatchObject({ got: [] });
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

  it('keeps the destination when the picture arrives while another picker is open', async () => {
    const pick = state(true, true);
    await createPickRecovery(vi.fn().mockResolvedValue(['x']), pick, noWait)();
    expect(pick.forget).not.toHaveBeenCalled();
  });

  it('a second call while one runs neither asks nor forgets', async () => {
    let answer: (got: string[]) => void = () => undefined;
    const ask = vi.fn(() => new Promise<string[]>((r) => (answer = r)));
    const pick = state();
    const recover = createPickRecovery(ask, pick, noWait);
    const first = recover();
    expect(await recover()).toMatchObject({ got: [] });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(pick.forget).not.toHaveBeenCalled();
    answer(['x']);
    expect(await first).toMatchObject({ got: ['x'] });
  });

  it('asks again on a call made after the last one ended', async () => {
    const ask = vi.fn().mockResolvedValue(['x']);
    const recover = createPickRecovery(ask, state(), noWait);
    await recover();
    await recover();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('waits half a second between asks', async () => {
    vi.useFakeTimers();
    try {
      const ask = vi.fn().mockResolvedValueOnce([]).mockResolvedValue(['x']);
      const first = createPickRecovery(ask, state())();
      await vi.advanceTimersByTimeAsync(499);
      expect(ask).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(await first).toMatchObject({ got: ['x'] });
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps its own destination when another pick is opened while it waits', async () => {
    let kept: string | null = 'doc';
    const forget = vi.fn();
    const ask = vi.fn(async () => {
      if (ask.mock.calls.length === 1) return [];
      kept = 'note';
      return ['x'];
    });
    const pick = { read: () => kept, picking: () => false, forget };
    expect(await createPickRecovery(ask, pick, noWait)()).toEqual({ got: ['x'], to: 'doc' });
    expect(forget).not.toHaveBeenCalled();
  });
});
