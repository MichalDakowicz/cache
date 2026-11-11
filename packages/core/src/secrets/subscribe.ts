import { getClient } from '../auth';
import { randomToken } from '../randomToken';

export type SecretsTable =
  'vault_items' | 'vault_history' | 'env_projects' | 'env_files' | 'env_entries';

const TABLES: SecretsTable[] = [
  'vault_items',
  'vault_history',
  'env_projects',
  'env_files',
  'env_entries',
];

/**
 * Tells which secrets table changed, nothing else: the rows are ciphertext and are read again
 * through the open session, never taken from the event. Own topic per subscription.
 */
export function subscribeSecrets(onChange: (table: SecretsTable) => void): () => void {
  const client = getClient();
  const channel = client.channel(`cache-secrets:${randomToken()}`);
  TABLES.forEach((table) =>
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => onChange(table)),
  );
  channel.subscribe();
  return () => void client.removeChannel(channel);
}
