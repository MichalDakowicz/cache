import { SecretsLocked } from '../lock/SecretsLocked';
import { useSecretsGate } from '../lock/secretsStore';

/** The password list is the next unit; until then only the locked board has anything to show. */
export function VaultScreen() {
  const gate = useSecretsGate();
  return gate.open ? null : <SecretsLocked gate={gate} />;
}
