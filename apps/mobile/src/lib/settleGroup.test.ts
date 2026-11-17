import { describe, expect, it, vi } from 'vitest';
import { createSettleGroup } from './settleGroup';

describe('createSettleGroup', () => {
  it('settles everything that waits, once', () => {
    const group = createSettleGroup();
    const a = vi.fn();
    const b = vi.fn();
    group.add(a);
    group.add(b);
    group.settleAll();
    group.settleAll();
    expect(a).toHaveBeenCalledOnce();
    expect(b).toHaveBeenCalledOnce();
    expect(group.size()).toBe(0);
  });

  it('leaves out what was taken out (an Undo)', () => {
    const group = createSettleGroup();
    const a = vi.fn();
    group.add(a)();
    group.settleAll();
    expect(a).not.toHaveBeenCalled();
  });

  it('drops everything without settling it', () => {
    const group = createSettleGroup();
    const a = vi.fn();
    group.add(a);
    group.dropAll();
    group.settleAll();
    expect(a).not.toHaveBeenCalled();
  });

  it('tells what was dropped, so its timer can stop', () => {
    const group = createSettleGroup();
    const dropped = vi.fn();
    group.add(vi.fn(), dropped);
    group.dropAll();
    expect(dropped).toHaveBeenCalledOnce();
  });
});
