import { Icon } from '../../ui/Icon';
import '../../styles.secrets.css';
import type { SecretsGate } from './secretsStore';
import { useSecretsLocked } from './useSecretsLocked';

/** Vault and Envs share this board while secrets are closed. */
export function SecretsLocked({ gate }: { gate: SecretsGate }) {
  const { password, change, busy, verifying, result, submit, hello, field } =
    useSecretsLocked(gate);
  if (gate.restoring) return null;

  return (
    <div className="unlock">
      <div className="unlock-box">
        <div className="unlock-icon">
          <Icon name="lock" />
        </div>
        <h1 className="page-title">Vault is locked</h1>
        <p className="page-meta">
          Confirm it&apos;s you to see passwords and env values. They lock again after 5 minutes.
        </p>
        <form onSubmit={(e) => void submit(e)}>
          {gate.method === 'biometric' && (
            <>
              <button
                className="pill primary lg"
                type="button"
                disabled={verifying}
                onClick={() => void hello()}
              >
                <Icon name="hello" />
                Use Windows Hello
              </button>
              <p className="or">or</p>
            </>
          )}
          <input
            className="input"
            type="password"
            placeholder="Password"
            aria-label="Password"
            autoComplete="current-password"
            ref={field}
            value={password}
            disabled={busy}
            onChange={(e) => change(e.target.value)}
          />
          {result && (
            <p className="hint error" role="alert">
              {result === 'wrong-password' && "That password doesn't match this instance."}
              {result === 'unreachable' && "Can't reach the server."}
              {result === 'rate-limited' && 'Too many tries. Wait a minute.'}
              {result === 'vault-broken' &&
                "The vault couldn't be opened with this password. Run scripts/setup-owner.mjs on the server to recover."}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
