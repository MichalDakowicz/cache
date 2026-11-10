import { useEffect, useRef } from 'react';
import { Icon } from '../../ui/Icon';
import '../../styles.secrets.css';
import type { SecretsGate } from './secretsStore';
import { useSecretsLocked } from './useSecretsLocked';

/** The prototype's "hello" glyph; the shared icon set does not carry it yet. */
function HelloIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9.5v1M15 9.5v1M12 9.5V13h-1M9.5 15.5c1.4 1.2 3.6 1.2 5 0" />
    </svg>
  );
}

/** Vault and Envs share this board while secrets are closed. */
export function SecretsLocked({ gate }: { gate: SecretsGate }) {
  const { password, change, busy, result, submit } = useSecretsLocked(gate);
  const field = useRef<HTMLInputElement>(null);
  const hello = gate.method === 'biometric';
  const hidden = gate.restoring;
  useEffect(() => {
    if (!hidden) field.current?.focus();
  }, [hidden]);
  if (hidden) return null;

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
          {hello && (
            <>
              <button
                className="pill primary lg"
                type="button"
                onClick={() => void gate.unlockWithBiometric()}
              >
                <HelloIcon />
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
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
