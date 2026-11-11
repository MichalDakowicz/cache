import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { heartbeat, registerDevice, renameDevice, revokeDevice } from './api';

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

/** Just enough of the client to mimic Postgres: upsert ignoring duplicates, update by id, the RPCs. */
function fakeClient(rows: Row[], calls: string[] = []): SupabaseClient {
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
  const rpc = (name: string, args: { p_device: string }) => {
    calls.push(name);
    const row = rows.find((r) => r.id === args.p_device);
    if (name === 'revoke_device') {
      if (row && !row.revoked_at) row.revoked_at = '2026-11-10T00:00:00Z';
      return done(null);
    }
    if (row && !row.revoked_at) row.last_seen = '2026-11-10T00:00:00Z';
    return done(row ? [row] : []);
  };
  return { from: () => table, rpc } as unknown as SupabaseClient;
}

describe('registerDevice', () => {
  it('uses the given name when the row is created', async () => {
    const rows: Row[] = [];
    const device = await registerDevice(fakeClient(rows), { id: 'a', name: 'Chrome on Windows' });
    expect(device.name).toBe('Chrome on Windows');
  });

  it('records the session through the heartbeat', async () => {
    const calls: string[] = [];
    await registerDevice(fakeClient([], calls), { id: 'a', name: 'Chrome on Windows' });
    expect(calls).toEqual(['device_heartbeat']);
  });

  it('never overwrites the name of an existing row', async () => {
    const rows: Row[] = [];
    const client = fakeClient(rows);
    await registerDevice(client, { id: 'a', name: 'Chrome on Windows' });
    await renameDevice(client, 'a', 'Home PC');
    const device = await registerDevice(client, { id: 'a', name: 'Chrome on Windows' });
    expect(device.name).toBe('Home PC');
    expect(rows).toHaveLength(1);
  });

  it('keeps names within the server limit', async () => {
    const rows: Row[] = [];
    await registerDevice(fakeClient(rows), { id: 'a', name: `  ${'x'.repeat(60)}` });
    expect(rows[0]?.name).toHaveLength(40);
    await registerDevice(fakeClient(rows), { id: 'b', name: '   ' });
    expect(rows[1]?.name).toBe('Device');
  });
});

describe('heartbeat and revokeDevice', () => {
  it('is missing for an unknown device', async () => {
    expect(await heartbeat(fakeClient([]), 'nope')).toEqual({ state: 'missing' });
  });

  it('tells a revoked device it was signed out', async () => {
    const rows: Row[] = [];
    const client = fakeClient(rows);
    await registerDevice(client, { id: 'a', name: 'Chrome on Windows' });
    expect((await heartbeat(client, 'a')).state).toBe('ok');
    await revokeDevice(client, 'a');
    expect(await heartbeat(client, 'a')).toEqual({ state: 'revoked' });
  });

  const refused = (session: unknown) =>
    ({
      rpc: () => Promise.resolve({ data: null, error: { message: 'signed out', code: '42501' } }),
      auth: { getSession: () => Promise.resolve({ data: { session }, error: null }) },
    }) as unknown as SupabaseClient;

  it('reports a session the server refuses (42501) as signed out when the client holds one', async () => {
    expect(await heartbeat(refused({ access_token: 'a.b.c' }), 'a')).toEqual({
      state: 'signed-out',
    });
  });

  it('does not call it a sign-out when the refusal came without a session (auth server down)', async () => {
    expect(await heartbeat(refused(null), 'a')).toEqual({ state: 'unreachable' });
  });

  it('does not call it a sign-out when the session cannot even be read', async () => {
    const client = {
      rpc: () => Promise.resolve({ data: null, error: { message: 'x', code: '42501' } }),
      auth: { getSession: () => Promise.reject(new TypeError('failed to fetch')) },
    } as unknown as SupabaseClient;
    expect(await heartbeat(client, 'a')).toEqual({ state: 'unreachable' });
  });

  it('still throws on other heartbeat errors', async () => {
    const client = {
      rpc: () => Promise.resolve({ data: null, error: { message: 'down', code: '57014' } }),
    } as unknown as SupabaseClient;
    await expect(heartbeat(client, 'a')).rejects.toThrow('down');
  });

  it('throws when the server refuses', async () => {
    const client = {
      rpc: () => Promise.resolve({ data: null, error: { message: 'not allowed' } }),
    } as unknown as SupabaseClient;
    await expect(revokeDevice(client, 'a')).rejects.toThrow('not allowed');
  });
});
