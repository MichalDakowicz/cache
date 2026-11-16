import '../../styles.vault.css';
import '../../styles.vault.otp.css';
import '../../styles.narrow.vault.css';
import { useBlockFileDrop } from '../../lib/useBlockFileDrop';
import { SecretsLocked } from '../lock/SecretsLocked';
import { useSecretsSession } from '../lock/secretsSession';
import { useSecretsGate } from '../lock/secretsStore';
import { VaultView } from './VaultView';

/** The locked board replaces the whole screen whenever secrets close: nothing stays mounted. */
export function VaultScreen() {
  // a screenshot dropped anywhere but on the login form is not opened by the browser
  useBlockFileDrop();
  const gate = useSecretsGate();
  const session = useSecretsSession();
  return gate.open && session ? <VaultView session={session} /> : <SecretsLocked gate={gate} />;
}
