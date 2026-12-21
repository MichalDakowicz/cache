import { describe, expect, it, vi } from 'vitest';

const kept = new Map<string, string>();
vi.mock('../../native/storage', () => ({
  keyValue: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  },
}));

const { forgetPick, keptPick, rememberPick } = await import('./pickDestination');

describe('the destination of a pick', () => {
  it('a doc and its caret line survive a kill, until forgotten', () => {
    expect(keptPick()).toBeNull();
    rememberPick({ kind: 'doc', id: 'd1', at: { row: 3, offset: 0 } });
    expect(keptPick()).toEqual({ kind: 'doc', id: 'd1', at: { row: 3, offset: 0 } });
    forgetPick();
    expect(keptPick()).toBeNull();
  });
});
