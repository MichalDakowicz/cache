import { describe, expect, it, vi } from 'vitest';

const routed = vi.fn();
const deleted = vi.fn();
vi.mock('../../native/cacheDir', () => ({ deleteCacheFile: deleted }));
vi.mock('./pickTarget', () => ({ routeRecovered: routed }));
const { handToBar, mountBar } = await import('./barHandoff');
const { runForgetHooks } = await import('../sync/forgetHooks');

const pic = { uri: 'file:///p.jpg' } as never;
const to = { kind: 'capture' as const, id: 'cap-1', at: null };
const bar = () => ({ id: () => 'x', saved: async () => false, stage: vi.fn() });

describe('a pick whose capture bar is gone', () => {
  it('goes to the bar on screen', () => {
    const now = bar();
    const gone = mountBar(now);
    handToBar([pic], to);
    expect(routed).toHaveBeenLastCalledWith([pic], to, now);
    gone();
  });

  it('waits for the next bar, once', () => {
    routed.mockClear();
    handToBar([pic], to);
    expect(routed).not.toHaveBeenCalled();
    const next = bar();
    mountBar(next)();
    mountBar(bar())();
    expect(routed.mock.calls).toEqual([[[pic], to, next]]);
  });

  it('stays with the newer bar when the older one goes away after it', () => {
    routed.mockClear();
    const older = mountBar(bar());
    const next = bar();
    const gone = mountBar(next);
    older();
    handToBar([pic], to);
    expect(routed.mock.calls).toEqual([[[pic], to, next]]);
    gone();
  });

  it('is dropped, with its file, on a sign-out', () => {
    routed.mockClear();
    handToBar([pic], to);
    runForgetHooks();
    mountBar(bar())();
    expect(routed).not.toHaveBeenCalled();
    expect(deleted).toHaveBeenCalledWith('file:///p.jpg');
  });
});
