import type { SecretSession } from '../session';
import { createVaultItem } from '../vault';
import type { ImportedLogin } from './types';

export interface ImportResult {
  imported: number;
  /** true when a create failed; the logins after it were not tried */
  failed: boolean;
}

/** Creates the logins one by one and stops at the first failure. */
export async function importLogins(
  session: SecretSession,
  logins: ImportedLogin[],
): Promise<ImportResult> {
  let imported = 0;
  for (const login of logins) {
    try {
      await createVaultItem(session, login);
    } catch {
      return { imported, failed: true };
    }
    imported++;
  }
  return { imported, failed: false };
}
