import type { QueuedOp } from '../src';
import { describe, expect, it } from 'vitest';
import { newlyRefused } from '../src/syncView/parked';

const op = (
  seq: number,
  state?: QueuedOp['state'],
  patch: Record<string, unknown> = { body: 'text' },
  kind: QueuedOp['kind'] = 'update',
): QueuedOp => ({
  seq,
  table: 'notes',
  id: `n${seq}`,
  kind,
  patch,
  baseUpdatedAt: null,
  baseBody: null,
  at: '2026-01-01T00:00:00.000Z',
  ...(state ? { state } : {}),
});

describe('newlyRefused', () => {
  it('reports an op the server refused for good only once', () => {
    const seen = new Set<number>();
    const queue = [op(1), op(2, 'parked-failed'), op(3, 'parked-conflict')];
    expect(newlyRefused(queue, seen).map((o) => o.seq)).toEqual([2]);
    expect(newlyRefused(queue, seen)).toEqual([]);
  });

  it('reports a later refusal on its own', () => {
    const seen = new Set<number>();
    newlyRefused([op(2, 'parked-failed')], seen);
    expect(newlyRefused([op(2, 'parked-failed'), op(5, 'parked-failed')], seen)).toHaveLength(1);
  });

  it('reports an op again when it is refused again after Try again made it ready', () => {
    const seen = new Set<number>();
    expect(newlyRefused([op(2, 'parked-failed')], seen)).toHaveLength(1);
    expect(newlyRefused([op(2)], seen)).toEqual([]);
    expect(newlyRefused([op(2, 'parked-failed')], seen)).toHaveLength(1);
  });

  it('reports a refused create or text write, not a pin, tint or archive', () => {
    const seen = new Set<number>();
    const queue = [
      op(1, 'parked-failed', { pinned: true }),
      op(2, 'parked-failed', { archived_at: 'x' }),
      op(3, 'parked-failed', {}, 'create'),
      op(4, 'parked-failed', { body: 'a' }),
    ];
    expect(newlyRefused(queue, seen).map((o) => o.seq)).toEqual([3, 4]);
    expect(seen.size).toBe(4);
  });
});
