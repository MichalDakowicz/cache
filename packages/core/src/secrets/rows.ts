import { getClient } from '../auth';
import { check, SecretsError } from './errors';
import { openJson, sealJson, type SealedColumns, type SecretSession } from './session';

export interface Meta {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** only on tables that have a trash; null while the row is live */
  trashedAt?: string | null;
}

export type SecretTable =
  'vault_items' | 'vault_history' | 'env_projects' | 'env_files' | 'env_entries';

interface Row extends SealedColumns {
  id: string;
  created_at: string;
  updated_at?: string;
  trashed_at?: string | null;
}

type Parent = { column: string; id: string };
export type Scope = 'live' | 'trashed';

const TRASHABLE: SecretTable[] = ['vault_items', 'env_projects', 'env_files'];
const isTrashable = (t: SecretTable) => TRASHABLE.includes(t);

/** vault_history is append-only: it has no updated_at. */
function columns(table: SecretTable): string {
  const base = 'id, ciphertext, nonce, created_at';
  if (table === 'vault_history') return base;
  return isTrashable(table) ? `${base}, updated_at, trashed_at` : `${base}, updated_at`;
}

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
  const rows = check(await q) as unknown as Row[];
  return Promise.all(rows.map((r) => decode<T>(session, r)));
}

/** The newest row of a table (optionally under a parent); only that one is decrypted. */
export async function newestRow<T>(
  session: SecretSession,
  table: SecretTable,
  parent?: Parent,
): Promise<(T & Meta) | null> {
  let q = getClient().from(table).select(columns(table));
  if (parent) q = q.eq(parent.column, parent.id);
  const rows = check(
    // id breaks a tie between rows written in the same instant, so the answer is stable
    await q.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1),
  ) as unknown as Row[];
  return rows[0] ? decode<T>(session, rows[0]) : null;
}

export async function getRow<T>(
  session: SecretSession,
  table: SecretTable,
  id: string,
): Promise<(T & Meta) | null> {
  const row = check(
    await getClient().from(table).select(columns(table)).eq('id', id).maybeSingle(),
  );
  return row ? decode<T>(session, row as unknown as Row) : null;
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
  const rows = check(await getClient().from(table).insert(records).select(columns(table)));
  return Promise.all((rows as unknown as Row[]).map((r) => decode<T>(session, r)));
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
      .select('id'),
  ) as unknown as unknown[];
  if (!rows.length) throw new SecretsError('request-failed');
}

export async function deleteRow(table: SecretTable, id: string): Promise<void> {
  check(await getClient().from(table).delete().eq('id', id));
}

const CHUNK = 100;

export async function deleteRowsByIds(table: SecretTable, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += CHUNK) {
    check(
      await getClient()
        .from(table)
        .delete()
        .in('id', ids.slice(i, i + CHUNK)),
    );
  }
}
