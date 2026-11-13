import '../../styles.secrets.css';
import { SecretsLockForm } from './SecretsLockForm';
import type { SecretsGate } from './secretsStore';

/** Vault and Envs share this board while secrets are closed. */
export function SecretsLocked({ gate }: { gate: SecretsGate }) {
  if (gate.restoring) return null;
  return (
    <div className="unlock">
      <SecretsLockForm gate={gate} />
    </div>
  );
}
