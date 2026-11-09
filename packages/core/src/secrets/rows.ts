import { getClient } from '../auth';
import { check } from './errors';
import { openJson, sealJson, type SealedColumns, type SecretSession } from './session';

export interface Meta {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export type SecretTable = 'vault_items' | 'env_projects' | 'env_files' | 'env_entries';

interface Row extends SealedColumns {
  id: string;
  created_at: string;
  updated_at: string;
}

const COLUMNS = 'id, ciphertext, nonce, created_at, updated_at';

async function decode<T>(session: SecretSession, row: Row): Promise<T & Meta> {
  const payload = await openJson<T>(session, row);
  return { ...payload, id: row.id, createdAt: row.created_at, updatedAt: row.updated_at };
}

/** Encrypted payloads only: whatever the caller puts in `payload` is sealed before it is sent. */
export async function listRows<T>(
  session: SecretSession,
  table: SecretTable,
  parent?: { column: string; id: string },
): Promise<(T & Meta)[]> {
  let q = getClient().from(table).select(COLUMNS).order('created_at');
  if (parent) q = q.eq(parent.column, parent.id);
  const rows = check(await q) as unknown as Row[];
  return Promise.all(rows.map((r) => decode<T>(session, r)));
}

export async function getRow<T>(
  session: SecretSession,
  table: SecretTable,
  id: string,
): Promise<(T & Meta) | null> {
  const row = check(await getClient().from(table).select(COLUMNS).eq('id', id).maybeSingle());
  return row ? decode<T>(session, row as unknown as Row) : null;
}

export async function insertRows<T>(
  session: SecretSession,
  table: SecretTable,
  payloads: T[],
  parent?: { column: string; id: string },
): Promise<(T & Meta)[]> {
  if (!payloads.length) return [];
  const records = await Promise.all(
    payloads.map(async (p) => ({
      ...(await sealJson(session, p)),
      ...(parent ? { [parent.column]: parent.id } : {}),
    })),
  );
  const rows = check(await getClient().from(table).insert(records).select(COLUMNS));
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
      .select(COLUMNS)
      .single(),
  );
  return decode<T>(session, row as unknown as Row);
}

export async function deleteRow(table: SecretTable, id: string): Promise<void> {
  check(await getClient().from(table).delete().eq('id', id));
}

export async function deleteRowsOf(
  table: SecretTable,
  parent: { column: string; id: string },
): Promise<void> {
  check(await getClient().from(table).delete().eq(parent.column, parent.id));
}
