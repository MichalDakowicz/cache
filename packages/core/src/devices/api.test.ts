import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { registerDevice, renameDevice } from './api';

interface Row {
  id: string;
  name: string;
  open_policy: string;
  secrets_policy: string;
  password_interval_days: number | null;
  last_seen: string | null;
  revoked_at: string | null;
  created_at: string;
}

/** Just enough of the query builder to mimic Postgres: upsert ignoring duplicates, update by id. */
function fakeClient(rows: Row[]): SupabaseClient {
  const done = (data: unknown) => Promise.resolve({ data, error: null });
  const table = {
    upsert: (value: { id: string; name: string }, opts: { ignoreDuplicates?: boolean }) => {
      const exists = rows.some((r) => r.id === value.id);
      if (!exists || !opts.ignoreDuplicates) {
        rows.push({
          ...value,
          open_policy: 'password',
          secrets_policy: 'password',
          password_interval_days: null,
          last_seen: null,
          revoked_at: null,
          created_at: '2026-11-09T00:00:00Z',
        });
      }
      return done(null);
    },
    update: (patch: Partial<Row>) => ({
      eq: (_: string, id: string) => {
        const row = rows.find((r) => r.id === id);
        if (row) Object.assign(row, patch);
        const chain = { select: () => chain, single: () => done(row) };
        return chain;
      },
    }),
  };
  return { from: () => table } as unknown as SupabaseClient;
}

describe('registerDevice', () => {
  it('uses the given name when the row is created', async () => {
    const rows: Row[] = [];
    const device = await registerDevice(fakeClient(rows), {
      id: 'a',
      name: 'Chrome on Windows',
      now: 0,
    });
    expect(device.name).toBe('Chrome on Windows');
  });

  it('never overwrites the name of an existing row', async () => {
    const rows: Row[] = [];
    const client = fakeClient(rows);
    await registerDevice(client, { id: 'a', name: 'Chrome on Windows', now: 0 });
    await renameDevice(client, 'a', 'Home PC');
    const device = await registerDevice(client, { id: 'a', name: 'Chrome on Windows', now: 1000 });
    expect(device.name).toBe('Home PC');
    expect(rows).toHaveLength(1);
  });
});
