import { getClient } from '../auth';
import { check, SecretsError } from './errors';
import {
  forgetRow,
  forgetRows,
  mirrorList,
  mirrorRow,
  readMirroredList,
  readMirroredRow,
  type Parent,
  type Scope,
  type SecretTable,
} from './copy';
import { openJson, sealJson, type SealedColumns, type SecretSession } from './session';

export type { Scope, SecretTable };

export interface Meta {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** only on tables that have a trash; null while the row is live */
  trashedAt?: string | null;
}

interface Row extends SealedColumns {
  id: string;
  created_at: string;
  updated_at?: string;
  trashed_at?: string | null;
}

const TRASHABLE: SecretTable[] = ['vault_items', 'env_projects', 'env_files'];
const isTrashable = (t: SecretTable) => TRASHABLE.includes(t);

/** The column that ties a child row to its parent; the copy filters by it offline. */
const PARENT_COLUMN: Partial<Record<SecretTable, string>> = {
  vault_history: 'item_id',
  env_files: 'project_id',
  env_entries: 'file_id',
};

/** vault_history is append-only: it has no updated_at. */
export function columns(table: SecretTable): string {
  const parent = PARENT_COLUMN[table];
  const base = `id, ciphertext, nonce, created_at${parent ? `, ${parent}` : ''}`;
  if (table === 'vault_history') return base;
  return isTrashable(table) ? `${base}, updated_at, trashed_at` : `${base}, updated_at`;
}

/** The request never reached the server (postgrest reports status 0), so the copy may answer. */
const unreachable = (r: { error: unknown; status?: number }): boolean =>
  r.error !== null && r.status === 0;

const oldestFirst = (a: Row, b: Row): number =>
  a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1;

async function decode<T>(session: SecretSession, row: Row): Promise<T & Meta> {
  const payload = await openJson<T>(session, row);
  const meta: Meta = {
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
  };
  if (row.trashed_at !== undefined) meta.trashedAt = row.trashed_at;
  return { ...payload, ...meta };
}

/** Encrypted payloads only: whatever the caller puts in `payload` is sealed before it is sent. */
export async function listRows<T>(
  session: SecretSession,
  table: SecretTable,
  parent?: Parent,
  scope: Scope = 'live',
): Promise<(T & Meta)[]> {
  let q = getClient().from(table).select(columns(table)).order('created_at');
  if (parent) q = q.eq(parent.column, parent.id);
  if (isTrashable(table)) {
    q = scope === 'trashed' ? q.not('trashed_at', 'is', null) : q.is('trashed_at', null);
  }
  const result = await q;
  if (unreachable(result)) {
    const kept = await readMirroredList(table, scope, parent);
    if (!kept) throw new SecretsError('request-failed');
    return Promise.all([...kept].sort(oldestFirst).map((r) => decode<T>(session, r)));
  }
  const rows = check(result) as unknown as Row[];
  await mirrorList(table, rows as unknown as Record<string, unknown>[], scope, parent);
  return Promise.all(rows.map((r) => decode<T>(session, r)));
}

/** What a write just returned goes into the copy, so offline viewing shows the latest ciphertext. */
const mirrorRows = (table: SecretTable, rows: Row[]): Promise<unknown> =>
  Promise.all(rows.map((r) => mirrorRow(table, r as unknown as Record<string, unknown>)));

/** The newest row of a table (optionally under a parent); only that one is decrypted. */
export async function newestRow<T>(
  session: SecretSession,
  table: SecretTable,
  parent?: Parent,
): Promise<(T & Meta) | null> {
  let q = getClient().from(table).select(columns(table));
  if (parent) q = q.eq(parent.column, parent.id);
  // id breaks a tie between rows written in the same instant, so the answer is stable
  const result = await q
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(1);
  if (unreachable(result)) {
    const kept = await readMirroredList(table, 'live', parent);
    if (!kept) throw new SecretsError('request-failed');
    const newest = [...kept].sort(oldestFirst).pop();
    return newest ? decode<T>(session, newest) : null;
  }
  const rows = check(result) as unknown as Row[];
  return rows[0] ? decode<T>(session, rows[0]) : null;
}

export async function getRow<T>(
  session: SecretSession,
  table: SecretTable,
  id: string,
): Promise<(T & Meta) | null> {
  const result = await getClient().from(table).select(columns(table)).eq('id', id).maybeSingle();
  if (unreachable(result)) {
    const kept = await readMirroredRow(table, id);
    return kept ? decode<T>(session, kept) : null;
  }
  const row = check(result) as unknown as Row | null;
  if (row) await mirrorRow(table, row as unknown as Record<string, unknown>);
  return row ? decode<T>(session, row) : null;
}

export async function insertRows<T>(
  session: SecretSession,
  table: SecretTable,
  payloads: T[],
  parent?: Parent,
): Promise<(T & Meta)[]> {
  if (!payloads.length) return [];
  const records = await Promise.all(
    payloads.map(async (p) => ({
      ...(await sealJson(session, p)),
      ...(parent ? { [parent.column]: parent.id } : {}),
    })),
  );
  const rows = check(
    await getClient().from(table).insert(records).select(columns(table)),
  ) as unknown as Row[];
  await mirrorRows(table, rows);
  return Promise.all(rows.map((r) => decode<T>(session, r)));
}

export async function updateRow<T>(
  session: SecretSession,
  table: SecretTable,
  id: string,
  payload: T,
): Promise<T & Meta> {
  const row = check(
    await getClient()
      .from(table)
      .update(await sealJson(session, payload))
      .eq('id', id)
      .select(columns(table))
      .single(),
  );
  await mirrorRow(table, row as unknown as Record<string, unknown>);
  return decode<T>(session, row as unknown as Row);
}

/** The server stamps the time (trigger); the value sent here only says "in the trash". */
export async function setTrashed(table: SecretTable, id: string, trashed: boolean): Promise<void> {
  if (!isTrashable(table)) throw new SecretsError('request-failed');
  const rows = check(
    await getClient()
      .from(table)
      .update({ trashed_at: trashed ? new Date().toISOString() : null })
      .eq('id', id)
      .select(columns(table)),
  ) as unknown as Row[];
  if (!rows.length) throw new SecretsError('request-failed');
  await mirrorRows(table, rows);
}

export async function deleteRow(table: SecretTable, id: string): Promise<void> {
  check(await getClient().from(table).delete().eq('id', id));
  await forgetRow(table, id);
}

const CHUNK = 100;

export async function deleteRowsByIds(table: SecretTable, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK);
    check(await getClient().from(table).delete().in('id', chunk));
    await forgetRows(table, chunk);
  }
}
