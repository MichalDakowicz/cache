import type { QueuedOp } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { newlyRefused } from './parked';

const op = (seq: number, state?: QueuedOp['state']): QueuedOp => ({
  seq,
  table: 'notes',
  id: `n${seq}`,
  kind: 'update',
  patch: {},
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
});
