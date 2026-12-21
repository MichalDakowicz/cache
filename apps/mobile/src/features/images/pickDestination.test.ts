import { describe, expect, it, vi } from 'vitest';

const kept = new Map<string, string>();
vi.mock('../../native/storage', () => ({
  keyValue: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  },
}));

const { hasKeptPick, rememberPick, takePickDestination } = await import('./pickDestination');

describe('the destination of a pick', () => {
  it('a doc and its caret line survive a kill, and are read once', () => {
    rememberPick({ kind: 'doc', id: 'd1', at: { row: 3, offset: 0 } });
    expect(takePickDestination()).toEqual({ kind: 'doc', id: 'd1', at: { row: 3, offset: 0 } });
    expect(takePickDestination()).toBeNull();
  });

  it('says whether a pick is still kept without reading it', () => {
    expect(hasKeptPick()).toBe(false);
    rememberPick({ kind: 'note', id: 'n1', at: null });
    expect(hasKeptPick()).toBe(true);
    expect(takePickDestination()?.id).toBe('n1');
    expect(hasKeptPick()).toBe(false);
  });
});
