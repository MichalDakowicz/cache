import type { KdfParams } from '@cache/crypto';

export type SecretTable =
  'vault_items' | 'vault_history' | 'env_projects' | 'env_files' | 'env_entries';

export type Scope = 'live' | 'trashed';
export type Parent = { column: string; id: string };

/** A secrets row exactly as the server sent it: ciphertext and nonce are still the bytea text. */
export interface SecretRowRecord {
  table: SecretTable;
  id: string;
  ciphertext: string;
  nonce: string;
  created_at: string;
  updated_at?: string;
  trashed_at?: string | null;
  item_id?: string;
  project_id?: string;
  file_id?: string;
}

/** The `key_wrap` row as the server stores it. Useless without the password. */
export interface StoredKeyWrap {
  wrapped_key: string;
  nonce: string;
  kdf_salt: string;
  kdf_params: KdfParams;
}

/** The slice of the device's local store that holds encrypted secrets. Never plaintext. */
export interface SecretsCopy {
  getSecretRows(table: SecretTable): Promise<SecretRowRecord[]>;
  writeSecretRows(table: SecretTable, put: SecretRowRecord[], removeIds: string[]): Promise<void>;
  getKeyWrap(): Promise<StoredKeyWrap | null>;
  setKeyWrap(wrap: StoredKeyWrap): Promise<void>;
  getMeta<T>(key: string): Promise<T | undefined>;
  setMeta(key: string, value: unknown): Promise<void>;
}

let provider: (() => Promise<SecretsCopy | null>) | null = null;
let offline: () => boolean = () => false;

/**
 * The app says where the copy lives; null while there is none (signed out, wiped, unavailable).
 * `knownOffline` lets the copy answer at once: a request would be retried for many seconds first.
 */
export function setSecretsCopyProvider(
  next: (() => Promise<SecretsCopy | null>) | null,
  knownOffline: () => boolean = () => false,
): void {
  provider = next;
  offline = knownOffline;
}

/** The server's answer, or null when it cannot be reached and the copy has to answer. */
export async function askServer<R extends { error: unknown; status?: number }>(
  request: PromiseLike<R>,
): Promise<R | null> {
  // a request that is never awaited is never sent
  if (offline()) return null;
  const result = await request;
  // postgrest reports status 0 for a request that never reached the server
  return result.error !== null && result.status === 0 ? null : result;
}

async function copy(): Promise<SecretsCopy | null> {
  try {
    return provider ? await provider() : null;
  } catch {
    return null;
  }
}

const TRASHABLE: SecretTable[] = ['vault_items', 'env_projects', 'env_files'];
const FIELDS = [
  'id',
  'ciphertext',
  'nonce',
  'created_at',
  'updated_at',
  'trashed_at',
  'item_id',
  'project_id',
  'file_id',
] as const;

/** Only the known columns are kept, so nothing else a response carried can reach the copy. */
function record(table: SecretTable, row: Record<string, unknown>): SecretRowRecord {
  const out: Record<string, unknown> = { table };
  for (const field of FIELDS) if (row[field] !== undefined) out[field] = row[field];
  return out as unknown as SecretRowRecord;
}

const inScope = (r: SecretRowRecord, scope: Scope, parent?: Parent): boolean => {
  if (parent && r[parent.column as 'item_id'] !== parent.id) return false;
  if (!TRASHABLE.includes(r.table)) return true;
  return (r.trashed_at == null) === (scope === 'live');
};

const readMark = (table: SecretTable, scope: Scope, parent?: Parent): string =>
  `secrets-read:${table}|${scope}|${parent ? `${parent.column}=${parent.id}` : ''}`;

/**
 * A list's read marker holds its table-and-scope generation as it was when the list was read.
 * Pruning the other scope bumps that generation, which makes every marker of this scope stale
 * without having to find them: a row that left one list may belong in the other.
 */
const generationKey = (table: SecretTable, scope: Scope): string => `secrets-gen:${table}|${scope}`;

const generationOf = async (store: SecretsCopy, table: SecretTable, scope: Scope) =>
  (await store.getMeta<number>(generationKey(table, scope))) ?? 0;

/** Remembers a list as the server just gave it; rows of that list the server no longer has go. */
export async function mirrorList(
  table: SecretTable,
  rows: Record<string, unknown>[],
  scope: Scope,
  parent?: Parent,
): Promise<void> {
  try {
    const store = await copy();
    if (!store) return;
    const put = rows.map((r) => record(table, r));
    const fresh = new Set(put.map((r) => r.id));
    const stale = (await store.getSecretRows(table))
      .filter((r) => inScope(r, scope, parent) && !fresh.has(r.id))
      .map((r) => r.id);
    await store.writeSecretRows(table, put, stale);
    if (stale.length && TRASHABLE.includes(table)) {
      const other = scope === 'live' ? 'trashed' : 'live';
      const next = (await generationOf(store, table, other)) + 1;
      await store.setMeta(generationKey(table, other), next);
    }
    await store.setMeta(readMark(table, scope, parent), await generationOf(store, table, scope));
  } catch {
    // the copy is a convenience: a failed write must never fail the read that fed it
  }
}

/** The copy's version of a list; null when this device never read that list from the server. */
export async function readMirroredList(
  table: SecretTable,
  scope: Scope,
  parent?: Parent,
): Promise<SecretRowRecord[] | null> {
  const store = await copy();
  if (!store) return null;
  const mark = await store.getMeta<number>(readMark(table, scope, parent));
  if (mark === undefined || mark !== (await generationOf(store, table, scope))) return null;
  return (await store.getSecretRows(table)).filter((r) => inScope(r, scope, parent));
}

/**
 * A whole table as the server just gave it: rows it no longer has go, and every list named counts
 * as read, so it can be answered offline although this device never showed it.
 */
export async function mirrorTable(
  table: SecretTable,
  rows: Record<string, unknown>[],
  lists: { scope: Scope; parent?: Parent }[],
): Promise<void> {
  try {
    const store = await copy();
    if (!store) return;
    const put = rows.map((r) => record(table, r));
    const fresh = new Set(put.map((r) => r.id));
    const stale = (await store.getSecretRows(table))
      .map((r) => r.id)
      .filter((id) => !fresh.has(id));
    await store.writeSecretRows(table, put, stale);
    for (const { scope, parent } of lists) {
      await store.setMeta(readMark(table, scope, parent), await generationOf(store, table, scope));
    }
  } catch {
    // see mirrorList
  }
}

export async function mirrorRow(table: SecretTable, row: Record<string, unknown>): Promise<void> {
  try {
    await (await copy())?.writeSecretRows(table, [record(table, row)], []);
  } catch {
    // see mirrorList
  }
}

/** The server cascades a delete to child rows; the copy must not keep what the server dropped. */
const CHILDREN: Partial<Record<SecretTable, [SecretTable, 'item_id' | 'project_id' | 'file_id']>> =
  {
    vault_items: ['vault_history', 'item_id'],
    env_projects: ['env_files', 'project_id'],
    env_files: ['env_entries', 'file_id'],
  };

/** A secret deleted for good is gone from this device too, with everything under it. */
export async function forgetRows(table: SecretTable, ids: string[]): Promise<void> {
  try {
    const store = await copy();
    if (!store || !ids.length) return;
    const gone = new Set(ids);
    await store.writeSecretRows(table, [], ids);
    const child = CHILDREN[table];
    if (!child) return;
    const orphans = (await store.getSecretRows(child[0]))
      .filter((r) => gone.has(r[child[1]] as string))
      .map((r) => r.id);
    await forgetRows(child[0], orphans);
  } catch {
    // see mirrorList
  }
}

export const forgetRow = (table: SecretTable, id: string): Promise<void> => forgetRows(table, [id]);

export async function readMirroredRow(
  table: SecretTable,
  id: string,
): Promise<SecretRowRecord | null> {
  const store = await copy();
  return (await store?.getSecretRows(table))?.find((r) => r.id === id) ?? null;
}

export async function mirrorKeyWrap(wrap: StoredKeyWrap): Promise<void> {
  try {
    await (
      await copy()
    )?.setKeyWrap({
      wrapped_key: wrap.wrapped_key,
      nonce: wrap.nonce,
      kdf_salt: wrap.kdf_salt,
      kdf_params: wrap.kdf_params,
    });
  } catch {
    // see mirrorList
  }
}

export async function readKeyWrap(): Promise<StoredKeyWrap | null> {
  try {
    return (await (await copy())?.getKeyWrap()) ?? null;
  } catch {
    return null;
  }
}
