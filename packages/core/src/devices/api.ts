import type { SupabaseClient } from '@supabase/supabase-js';
import type { DevicePolicy, IntervalDays, Policy } from './policy';

export interface Device {
  id: string;
  name: string;
  policy: DevicePolicy;
  lastSeen: number | null;
  createdAt: number;
}

interface DeviceRow {
  id: string;
  name: string;
  open_policy: Policy;
  secrets_policy: Policy;
  password_interval_days: IntervalDays | null;
  last_seen: string | null;
  revoked_at: string | null;
  created_at: string;
}

const COLUMNS =
  'id, name, open_policy, secrets_policy, password_interval_days, last_seen, revoked_at, created_at';

const ms = (iso: string | null): number | null => (iso ? Date.parse(iso) : null);

export function rowToDevice(row: DeviceRow): Device {
  return {
    id: row.id,
    name: row.name,
    policy: {
      open: row.open_policy,
      secrets: row.secrets_policy,
      passwordIntervalDays: row.password_interval_days ?? 'automatic',
    },
    lastSeen: ms(row.last_seen),
    createdAt: ms(row.created_at) ?? 0,
  };
}

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

const toColumns = (p: Partial<DevicePolicy>) => ({
  ...(p.open && { open_policy: p.open }),
  ...(p.secrets && { secrets_policy: p.secrets }),
  ...(p.passwordIntervalDays !== undefined && {
    password_interval_days: p.passwordIntervalDays === 'automatic' ? null : p.passwordIntervalDays,
  }),
});

/**
 * First sign-in on this device. The id is chosen here so the device can find its row again.
 * The given name only applies when the row is created: a row that exists keeps the name it has.
 */
export async function registerDevice(
  client: SupabaseClient,
  input: { id: string; name: string; now: number },
): Promise<Device> {
  check(
    await client
      .from('devices')
      .upsert({ id: input.id, name: input.name }, { onConflict: 'id', ignoreDuplicates: true }),
  );
  const row = check(
    await client
      .from('devices')
      .update({ last_seen: new Date(input.now).toISOString() })
      .eq('id', input.id)
      .select(COLUMNS)
      .single(),
  );
  return rowToDevice(row as unknown as DeviceRow);
}

/** Sets the name shown in Devices. */
export async function renameDevice(
  client: SupabaseClient,
  id: string,
  name: string,
): Promise<void> {
  check(await client.from('devices').update({ name }).eq('id', id).select('id').single());
}

export type Heartbeat =
  { state: 'ok'; device: Device } | { state: 'revoked' } | { state: 'missing' };

/** Marks the device seen and tells it whether it was signed out from another device. */
export async function heartbeat(
  client: SupabaseClient,
  id: string,
  now: number,
): Promise<Heartbeat> {
  const row = check(
    await client
      .from('devices')
      .update({ last_seen: new Date(now).toISOString() })
      .eq('id', id)
      .select(COLUMNS)
      .maybeSingle(),
  ) as unknown as DeviceRow | null;
  if (!row) return { state: 'missing' };
  if (row.revoked_at) return { state: 'revoked' };
  return { state: 'ok', device: rowToDevice(row) };
}

export async function getDevicePolicy(client: SupabaseClient, id: string): Promise<DevicePolicy> {
  const row = check(await client.from('devices').select(COLUMNS).eq('id', id).single());
  return rowToDevice(row as unknown as DeviceRow).policy;
}

export async function setDevicePolicy(
  client: SupabaseClient,
  id: string,
  patch: Partial<DevicePolicy>,
): Promise<DevicePolicy> {
  const row = check(
    await client.from('devices').update(toColumns(patch)).eq('id', id).select(COLUMNS).single(),
  );
  return rowToDevice(row as unknown as DeviceRow).policy;
}

/** Devices still signed in, most recently seen first. */
export async function listDevices(client: SupabaseClient): Promise<Device[]> {
  const rows = check(
    await client
      .from('devices')
      .select(COLUMNS)
      .is('revoked_at', null)
      .order('last_seen', { ascending: false, nullsFirst: false }),
  );
  return (rows as unknown as DeviceRow[]).map(rowToDevice);
}

/** Signs another device out: it sees this on its next heartbeat. */
export async function revokeDevice(client: SupabaseClient, id: string, now: number): Promise<void> {
  check(
    await client
      .from('devices')
      .update({ revoked_at: new Date(now).toISOString() })
      .eq('id', id)
      .select('id'),
  );
}
