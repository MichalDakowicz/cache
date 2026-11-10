import '../../styles.vault.css';
import '../../styles.vault.otp.css';
import { SecretsLocked } from '../lock/SecretsLocked';
import { useSecretsSession } from '../lock/secretsSession';
import { useSecretsGate } from '../lock/secretsStore';
import { VaultView } from './VaultView';

/** The locked board replaces the whole screen whenever secrets close: nothing stays mounted. */
export function VaultScreen() {
  const gate = useSecretsGate();
  const session = useSecretsSession();
  return gate.open && session ? <VaultView session={session} /> : <SecretsLocked gate={gate} />;
}
