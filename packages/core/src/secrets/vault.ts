import { sendKeepalive } from '../keepalive';
import { estimateBits, WEAK_BITS } from './generator';
import { SecretsError } from './errors';
import { sealOldPassword } from './history';
import { deleteRow, getRow, insertRows, listRows, setTrashed, updateRow, type Meta } from './rows';
import type { SecretSession } from './session';

export interface VaultLogin {
  title: string;
  username: string;
  password: string;
  url: string;
  notes: string;
  /** base32 secret or otpauth:// URI */
  totp: string;
}

export type VaultItem = VaultLogin & Meta;
export type VaultInput = Partial<VaultLogin> & { title: string };

const EMPTY: VaultLogin = { title: '', username: '', password: '', url: '', notes: '', totp: '' };

function normalise(input: Partial<VaultLogin>): VaultLogin {
  return {
    title: input.title ?? '',
    username: input.username ?? '',
    password: input.password ?? '',
    url: input.url ?? '',
    notes: input.notes ?? '',
    totp: input.totp ?? '',
  };
}

const byTitle = (a: VaultItem, b: VaultItem) => a.title.localeCompare(b.title);

/** Live items only; the trash has its own list. */
export async function listVaultItems(session: SecretSession): Promise<VaultItem[]> {
  const items = await listRows<VaultLogin>(session, 'vault_items');
  return items.map((i) => ({ ...EMPTY, ...i })).sort(byTitle);
}

export async function listTrashedVaultItems(session: SecretSession): Promise<VaultItem[]> {
  const items = await listRows<VaultLogin>(session, 'vault_items', undefined, 'trashed');
  return items.map((i) => ({ ...EMPTY, ...i })).sort(byTitle);
}

/** A live item; null when it is missing or in the trash. */
export async function getVaultItem(session: SecretSession, id: string): Promise<VaultItem | null> {
  const item = await getRow<VaultLogin>(session, 'vault_items', id);
  return item && !item.trashedAt ? { ...EMPTY, ...item } : null;
}

export async function createVaultItem(
  session: SecretSession,
  input: VaultInput,
): Promise<VaultItem> {
  const [created] = await insertRows(session, 'vault_items', [normalise(input)]);
  if (!created) throw new SecretsError('request-failed');
  return created;
}

const FIELDS = Object.keys(EMPTY) as (keyof VaultLogin)[];

/**
 * Merges `patch` into the item as stored right now, so fields the caller did not touch keep
 * whatever another tab saved meanwhile. Nothing is written when nothing changes. A changed
 * password is sealed into the item's history first, so a failed write loses nothing. A missing
 * or trashed item is refused.
 */
export async function updateVaultItem(
  session: SecretSession,
  id: string,
  patch: Partial<VaultLogin>,
): Promise<VaultItem> {
  const current = await getVaultItem(session, id);
  if (!current) throw new SecretsError('not-found');
  const next = normalise({ ...current, ...patch });
  if (FIELDS.every((f) => next[f] === current[f])) return current;
  if (current.password && next.password !== current.password) {
    await sealOldPassword(session, id, current.password);
  }
  return updateRow(session, 'vault_items', id, next);
}

export const trashVaultItem = (id: string) => setTrashed('vault_items', id, true);
export const restoreVaultItem = (id: string) => setTrashed('vault_items', id, false);

/** Delete forever: also removes the item's password history. */
export const deleteVaultItem = (id: string) => deleteRow('vault_items', id);

/** Delete forever as the page closes: a keepalive request that outlives it. False when it could not be sent. */
export const deleteVaultItemOnLeave = (id: string): boolean =>
  sendKeepalive('DELETE', 'vault_items', id);

function groupByPassword(items: VaultItem[]): Map<string, VaultItem[]> {
  const groups = new Map<string, VaultItem[]>();
  for (const i of items) {
    if (i.password) groups.set(i.password, [...(groups.get(i.password) ?? []), i]);
  }
  return groups;
}

/** Ids of items sharing a password with at least one other item. */
export function reusedPasswordIds(items: VaultItem[]): string[] {
  const groups = groupByPassword(items);
  return items.filter((i) => (groups.get(i.password)?.length ?? 0) > 1).map((i) => i.id);
}

/** For each reused item, the titles of the other items with the same password. */
export function reusedPasswordTitles(items: VaultItem[]): Map<string, string[]> {
  const groups = groupByPassword(items);
  const out = new Map<string, string[]>();
  for (const i of items) {
    const others = (groups.get(i.password) ?? []).filter((o) => o.id !== i.id);
    if (i.password && others.length)
      out.set(
        i.id,
        others.map((o) => o.title),
      );
  }
  return out;
}

/** Ids of items whose password is estimated below WEAK_BITS. Empty passwords are not counted. */
export function weakPasswordIds(items: VaultItem[]): string[] {
  return items.filter((i) => i.password && estimateBits(i.password) < WEAK_BITS).map((i) => i.id);
}
