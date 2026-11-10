import { SecretsLocked } from '../lock/SecretsLocked';
import { useSecretsGate } from '../lock/secretsStore';

/** The env files screen is a later unit; until then only the locked board has anything to show. */
export function EnvsScreen() {
  const gate = useSecretsGate();
  return gate.open ? null : <SecretsLocked gate={gate} />;
}
