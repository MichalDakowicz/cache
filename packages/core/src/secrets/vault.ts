import { SecretsError } from './errors';
import { deleteRow, getRow, insertRows, listRows, updateRow, type Meta } from './rows';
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

export async function listVaultItems(session: SecretSession): Promise<VaultItem[]> {
  const items = await listRows<VaultLogin>(session, 'vault_items');
  const merged = items.map((i) => ({ ...EMPTY, ...i }));
  return merged.sort((a, b) => a.title.localeCompare(b.title));
}

export async function getVaultItem(session: SecretSession, id: string): Promise<VaultItem | null> {
  const item = await getRow<VaultLogin>(session, 'vault_items', id);
  return item ? { ...EMPTY, ...item } : null;
}

export async function createVaultItem(
  session: SecretSession,
  input: VaultInput,
): Promise<VaultItem> {
  const [created] = await insertRows(session, 'vault_items', [normalise(input)]);
  if (!created) throw new SecretsError('request-failed');
  return created;
}

export async function updateVaultItem(
  session: SecretSession,
  id: string,
  patch: Partial<VaultLogin>,
): Promise<VaultItem> {
  const current = await getVaultItem(session, id);
  if (!current) throw new SecretsError('request-failed');
  return updateRow(session, 'vault_items', id, normalise({ ...current, ...patch }));
}

export const deleteVaultItem = (id: string) => deleteRow('vault_items', id);

/** Ids of items sharing a password with at least one other item. */
export function reusedPasswordIds(items: VaultItem[]): string[] {
  const counts = new Map<string, number>();
  for (const i of items) if (i.password) counts.set(i.password, (counts.get(i.password) ?? 0) + 1);
  return items.filter((i) => (counts.get(i.password) ?? 0) > 1).map((i) => i.id);
}
