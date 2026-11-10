import { describe, expect, it, vi } from 'vitest';
import { createTaker, type TakerDeps } from './generatorTake';

const later = <T>(value: T) => new Promise<T>((r) => setTimeout(() => r(value), 0));

function make(over: Partial<TakerDeps> = {}) {
  const take = vi.fn<(password: string) => Promise<boolean> | boolean>(() => later(true));
  const deps: TakerDeps = {
    take,
    copy: vi.fn(() => later(true)),
    extend: vi.fn(),
    alive: vi.fn(() => true),
    ...over,
  };
  return { deps, take, taker: createTaker(deps) };
}

describe('Use', () => {
  it('keeps the password, extends the window and says the popover can close', async () => {
    const { deps, take, taker } = make();
    expect(await taker.use('fake-1')).toBe(true);
    expect(take).toHaveBeenCalledWith('fake-1');
    expect(deps.extend).toHaveBeenCalled();
  });
  it('stays open when the password was not taken', async () => {
    const { taker } = make({ take: vi.fn(() => later(false)) });
    expect(await taker.use('fake-1')).toBe(false);
  });
  it('a double click saves once', async () => {
    const { take, taker } = make();
    const [a, b] = await Promise.all([taker.use('fake-1'), taker.use('fake-1')]);
    expect(take).toHaveBeenCalledTimes(1);
    expect([a, b]).toEqual([true, false]);
  });
  it('after the popover is gone it starts nothing', async () => {
    const take = vi.fn(() => true);
    const { taker } = make({ alive: () => false, take });
    expect(await taker.use('fake-1')).toBe(false);
    expect(take).not.toHaveBeenCalled();
  });
  it('a popover that went while it was saving is not asked to close', async () => {
    let alive = true;
    const { taker } = make({
      alive: () => alive,
      take: async () => {
        alive = false;
        return true;
      },
    });
    expect(await taker.use('fake-1')).toBe(false);
  });
});

describe('Copy', () => {
  it('copies and also keeps the password, leaving the popover open', async () => {
    const { deps, take, taker } = make();
    await taker.copy('fake-1');
    expect(deps.copy).toHaveBeenCalledWith('fake-1');
    expect(take).toHaveBeenCalledWith('fake-1');
    expect(deps.extend).toHaveBeenCalled();
  });
  it('copies before it keeps, so the saved toast is the last word', async () => {
    const order: string[] = [];
    const { taker } = make({
      copy: async () => {
        order.push('copy');
        return true;
      },
      take: async () => {
        order.push('take');
        return true;
      },
    });
    await taker.copy('fake-1');
    expect(order).toEqual(['copy', 'take']);
  });
  it('Use afterwards with the same value only closes: no second save', async () => {
    const { take, taker } = make();
    await taker.copy('fake-1');
    expect(await taker.use('fake-1')).toBe(true);
    expect(take).toHaveBeenCalledTimes(1);
  });
  it('Use with another value after a Copy keeps that one too', async () => {
    const { take, taker } = make();
    await taker.copy('fake-1');
    await taker.use('fake-2');
    expect(take.mock.calls.map((c) => c[0])).toEqual(['fake-1', 'fake-2']);
  });
  it('copying the same value twice keeps it once', async () => {
    const { deps, take, taker } = make();
    await taker.copy('fake-1');
    await taker.copy('fake-1');
    expect(deps.copy).toHaveBeenCalledTimes(2);
    expect(take).toHaveBeenCalledTimes(1);
  });
  it('keeps nothing when the browser refused the copy', async () => {
    const { take, taker } = make({ copy: vi.fn(() => later(false)) });
    await taker.copy('fake-1');
    expect(take).not.toHaveBeenCalled();
  });
  it('in a draft it fills the form (take is the fill) and Use then only closes', async () => {
    const fill = vi.fn();
    const { taker } = make({
      take: (p) => {
        fill(p);
        return true;
      },
    });
    await taker.copy('fake-1');
    expect(fill).toHaveBeenCalledWith('fake-1');
    expect(await taker.use('fake-1')).toBe(true);
    expect(fill).toHaveBeenCalledTimes(1);
  });
  it('does nothing once the popover is gone', async () => {
    const { deps, take, taker } = make({ alive: () => false });
    await taker.copy('fake-1');
    expect(deps.copy).not.toHaveBeenCalled();
    expect(take).not.toHaveBeenCalled();
  });
  it('reports busy while it keeps the password', async () => {
    const busy: boolean[] = [];
    const { taker } = make({ onBusy: (b) => busy.push(b) });
    await taker.copy('fake-1');
    expect(busy).toEqual([true, false]);
  });
});
