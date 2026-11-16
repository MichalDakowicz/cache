import '../../styles.vault.css';
import '../../styles.envs.css';
import '../../styles.narrow.vault.css';
import '../../styles.narrow.envs.css';
import { useBlockFileDrop } from '../../lib/useBlockFileDrop';
import { SecretsLocked } from '../lock/SecretsLocked';
import { useSecretsSession } from '../lock/secretsSession';
import { useSecretsGate } from '../lock/secretsStore';
import { EnvsView } from './EnvsView';

/** The locked board replaces the whole screen whenever secrets close: nothing stays mounted. */
export function EnvsScreen() {
  // a file dropped anywhere but on a target is not opened by the browser, locked or not
  useBlockFileDrop();
  const gate = useSecretsGate();
  const session = useSecretsSession();
  return gate.open && session ? <EnvsView session={session} /> : <SecretsLocked gate={gate} />;
}
