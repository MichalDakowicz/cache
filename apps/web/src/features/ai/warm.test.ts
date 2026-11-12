import { describe, expect, it, vi } from 'vitest';
import { createWarmer } from './warm';

describe('createWarmer', () => {
  it('calls at most once per interval', () => {
    let t = 1_000_000;
    const call = vi.fn(() => Promise.resolve());
    const warm = createWarmer(
      call,
      () => true,
      () => t,
      60_000,
    );
    warm();
    t += 59_999;
    warm();
    expect(call).toHaveBeenCalledTimes(1);
    t += 1;
    warm();
    expect(call).toHaveBeenCalledTimes(2);
  });

  it('does nothing, and does not spend the interval, when not ready', () => {
    let ok = false;
    const call = vi.fn(() => Promise.resolve());
    const warm = createWarmer(
      call,
      () => ok,
      () => 5,
      60_000,
    );
    warm();
    expect(call).not.toHaveBeenCalled();
    ok = true;
    warm();
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('ignores a failing call', async () => {
    const call = vi.fn(() => Promise.reject(new Error('503')));
    createWarmer(call, () => true)();
    await Promise.resolve();
    expect(call).toHaveBeenCalledTimes(1);
  });
});
