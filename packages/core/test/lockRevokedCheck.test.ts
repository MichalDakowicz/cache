import { describe, expect, it, vi } from 'vitest';
import { wipeIfRevoked } from '../src/lock/revokedCheck';

const run = (
  answer: boolean | null,
  over: { server?: string | null; deviceId?: string | null } = {},
) => {
  const wipe = vi.fn(async () => {});
  const ask = vi.fn(async () => answer);
  const done = wipeIfRevoked({
    server: 'https://a.test',
    deviceId: 'dev',
    ...over,
    ask,
    wipe,
  });
  return { done, wipe, ask };
};

describe('wipeIfRevoked', () => {
  it('wipes on a clear yes only', async () => {
    const yes = run(true);
    expect(await yes.done).toBe(true);
    expect(yes.wipe).toHaveBeenCalledTimes(1);
    expect(yes.ask).toHaveBeenCalledWith('https://a.test', 'dev');
    for (const answer of [false, null]) {
      const r = run(answer);
      expect(await r.done).toBe(false);
      expect(r.wipe).not.toHaveBeenCalled();
    }
  });
  it('does not even ask without a server or a device id', async () => {
    for (const over of [{ server: null }, { deviceId: null }]) {
      const r = run(true, over);
      expect(await r.done).toBe(false);
      expect(r.ask).not.toHaveBeenCalled();
    }
  });
});
