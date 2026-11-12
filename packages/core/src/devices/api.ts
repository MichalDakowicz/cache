import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ClipboardClearSeconds,
  DevicePolicy,
  IntervalDays,
  LockAfterMinutes,
  OfflineLimitDays,
  Policy,
  SecretsOpenMinutes,
} from './policy';
import { DEFAULT_POLICY } from './policy';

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
  lock_after_minutes?: LockAfterMinutes;
  secrets_open_minutes?: SecretsOpenMinutes;
  clipboard_clear_seconds?: ClipboardClearSeconds;
  offline_limit_days?: OfflineLimitDays;
  last_seen: string | null;
  revoked_at: string | null;
  created_at: string;
}

const COLUMNS =
  'id, name, open_policy, secrets_policy, password_interval_days, lock_after_minutes, secrets_open_minutes, clipboard_clear_seconds, offline_limit_days, last_seen, revoked_at, created_at';

const ms = (iso: string | null): number | null => (iso ? Date.parse(iso) : null);

export function rowToDevice(row: DeviceRow): Device {
  return {
    id: row.id,
    name: row.name,
    policy: {
      open: row.open_policy,
      secrets: row.secrets_policy,
      passwordIntervalDays: row.password_interval_days ?? 'automatic',
      lockAfterMinutes: row.lock_after_minutes ?? DEFAULT_POLICY.lockAfterMinutes,
      secretsOpenMinutes: row.secrets_open_minutes ?? DEFAULT_POLICY.secretsOpenMinutes,
      clipboardClearSeconds: row.clipboard_clear_seconds ?? DEFAULT_POLICY.clipboardClearSeconds,
      offlineLimitDays: row.offline_limit_days ?? DEFAULT_POLICY.offlineLimitDays,
    },
    lastSeen: ms(row.last_seen),
    createdAt: ms(row.created_at) ?? 0,
  };
}

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

export const toColumns = (p: Partial<DevicePolicy>) => ({
  ...(p.open && { open_policy: p.open }),
  ...(p.secrets && { secrets_policy: p.secrets }),
  ...(p.passwordIntervalDays !== undefined && {
    password_interval_days: p.passwordIntervalDays === 'automatic' ? null : p.passwordIntervalDays,
  }),
  ...(p.lockAfterMinutes !== undefined && { lock_after_minutes: p.lockAfterMinutes }),
  ...(p.secretsOpenMinutes !== undefined && { secrets_open_minutes: p.secretsOpenMinutes }),
  ...(p.clipboardClearSeconds !== undefined && {
    clipboard_clear_seconds: p.clipboardClearSeconds,
  }),
  ...(p.offlineLimitDays !== undefined && { offline_limit_days: p.offlineLimitDays }),
});

const NAME_MAX = 40;
const cleanName = (name: string): string => name.trim().slice(0, NAME_MAX).trim();

/**
 * First sign-in on this device. The id is chosen here so the device can find its row again.
 * The given name only applies when the row is created: a row that exists keeps the name it has.
 * The heartbeat that follows records this device's session on the row.
 */
export async function registerDevice(
  client: SupabaseClient,
  input: { id: string; name: string },
): Promise<Device> {
  check(
    await client
      .from('devices')
      .upsert(
        { id: input.id, name: cleanName(input.name) || 'Device' },
        { onConflict: 'id', ignoreDuplicates: true },
      ),
  );
  const result = await heartbeat(client, input.id);
  if (result.state !== 'ok') throw new Error('Could not register this device');
  return result.device;
}

/** Sets the name shown in Devices. An empty name is ignored. */
export async function renameDevice(
  client: SupabaseClient,
  id: string,
  name: string,
): Promise<void> {
  const clean = cleanName(name);
  if (!clean) return;
  check(await client.from('devices').update({ name: clean }).eq('id', id).select('id').single());
}

export type Heartbeat =
  | { state: 'ok'; device: Device }
  | { state: 'revoked' }
  | { state: 'missing' }
  /** The server no longer accepts this session at all (e.g. it was ended from another device). */
  | { state: 'signed-out' }
  /** A refusal that came without a session: the auth server is down, the session is not gone. */
  | { state: 'unreachable' };

/**
 * Marks the device seen (on the server clock) and tells it whether it was signed out from
 * another device. A revoked device's session is gone server-side too; a session the server
 * refuses outright (42501) is 'signed-out', but only while this client still holds one: with an
 * expired token and the auth server down the client falls back to the anon key, which PostgREST
 * refuses the same way, and that is no sign-out.
 */
export async function heartbeat(client: SupabaseClient, id: string): Promise<Heartbeat> {
  const res = await client.rpc('device_heartbeat', { p_device: id });
  if ((res.error as { code?: string } | null)?.code === '42501') {
    const held = await client.auth.getSession().then(
      ({ data }) => data.session !== null,
      () => false,
    );
    return { state: held ? 'signed-out' : 'unreachable' };
  }
  const rows = check(res) as unknown as DeviceRow[] | null;
  const row = rows?.[0];
  if (!row) return { state: 'missing' };
  if (row.revoked_at) return { state: 'revoked' };
  return { state: 'ok', device: rowToDevice(row) };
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

/** Signs a device out for good: the server revokes it and ends its session. */
export async function revokeDevice(client: SupabaseClient, id: string): Promise<void> {
  check(await client.rpc('revoke_device', { p_device: id }));
}
