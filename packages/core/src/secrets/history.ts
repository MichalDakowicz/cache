import { insertRows, listRows, newestRow } from './rows';
import type { SecretSession } from './session';

export interface PasswordVersion {
  id: string;
  password: string;
  /** when this password was replaced */
  replacedAt: string;
}

const itemOf = (id: string) => ({ column: 'item_id', id });

/** Seals a password that is about to be replaced. Ciphertext only, like every secret row. */
export async function sealOldPassword(
  session: SecretSession,
  itemId: string,
  password: string,
): Promise<void> {
  // A retry after a failed item update would otherwise seal the same password twice.
  const newest = await newestRow<{ password: string }>(session, 'vault_history', itemOf(itemId));
  if (newest?.password === password) return;
  await insertRows(session, 'vault_history', [{ password }], itemOf(itemId));
}

/** Previous passwords of one login, newest first. */
export async function listPasswordHistory(
  session: SecretSession,
  itemId: string,
): Promise<PasswordVersion[]> {
  const rows = await listRows<{ password: string }>(session, 'vault_history', itemOf(itemId));
  // Rows arrive oldest first; reversing before the stable sort keeps same-instant rows in order.
  return rows
    .reverse()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((r) => ({ id: r.id, password: r.password, replacedAt: r.createdAt }));
}
