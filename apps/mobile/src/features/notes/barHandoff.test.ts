import { describe, expect, it, vi } from 'vitest';

const routed = vi.fn();
vi.mock('./pickTarget', () => ({ routeRecovered: routed }));
const { handToBar, mountBar } = await import('./barHandoff');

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
});
