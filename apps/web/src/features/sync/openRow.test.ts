import type { ViewRow } from '@cache/core';
import { describe, expect, it, vi } from 'vitest';
import { findRow, LookupFailed, type FirstPull } from './openRow';

const stored = { id: 'a', updated_at: 't', pending: false, base: null } as ViewRow;

function fakeEngine(opts: { rows?: ViewRow[]; offline?: boolean; fetches?: ViewRow }) {
  const held = [...(opts.rows ?? [])];
  return {
    row: vi.fn(async (_t: string, id: string) => held.find((r) => r.id === id) ?? null),
    applyChange: vi.fn(async () => {
      if (opts.fetches) held.push(opts.fetches);
    }),
    status: () => ({ offline: !!opts.offline }) as never,
  };
}

const settled = (value: boolean): FirstPull => ({
  settled: () => value,
  whenSettled: async () => undefined,
});

describe('findRow', () => {
  it('returns a row the copy has without waiting or asking', async () => {
    const engine = fakeEngine({ rows: [stored] });
    const never: FirstPull = {
      settled: () => false,
      whenSettled: () => new Promise(() => undefined),
    };
    expect(await findRow(engine, never, 'notes', 'a')).toBe(stored);
    expect(engine.applyChange).not.toHaveBeenCalled();
  });

  it('waits for the first pull, then reads again', async () => {
    const engine = fakeEngine({});
    let done = false;
    const pull: FirstPull = {
      settled: () => done,
      whenSettled: async () => {
        done = true;
        engine.row.mockImplementationOnce(async () => stored);
      },
    };
    expect(await findRow(engine, pull, 'docs', 'a')).toBe(stored);
    expect(engine.applyChange).not.toHaveBeenCalled();
  });

  it('asks the server for that one row when it is still missing online', async () => {
    const engine = fakeEngine({ fetches: stored });
    expect(await findRow(engine, settled(true), 'notes', 'a')).toBe(stored);
    expect(engine.applyChange).toHaveBeenCalledWith('notes', { type: 'update', id: 'a' });
  });

  it('does not ask while offline, and a row the server does not have is missing', async () => {
    const off = fakeEngine({ offline: true });
    expect(await findRow(off, settled(true), 'notes', 'a')).toBeNull();
    expect(off.applyChange).not.toHaveBeenCalled();
    const on = fakeEngine({});
    expect(await findRow(on, settled(true), 'notes', 'a')).toBeNull();
    expect(on.applyChange).toHaveBeenCalledOnce();
  });

  it('fails instead of reporting missing when the server read did not get through', async () => {
    const engine = fakeEngine({});
    let failures = 0;
    engine.applyChange.mockImplementation(async () => {
      failures += 1;
    });
    const pull: FirstPull = { ...settled(true), fetchFailures: () => failures };
    await expect(findRow(engine, pull, 'docs', 'a')).rejects.toBeInstanceOf(LookupFailed);
  });

  it('still reports missing when the server answered and had no such row', async () => {
    const engine = fakeEngine({});
    const pull: FirstPull = { ...settled(true), fetchFailures: () => 0 };
    expect(await findRow(engine, pull, 'docs', 'a')).toBeNull();
  });
});
