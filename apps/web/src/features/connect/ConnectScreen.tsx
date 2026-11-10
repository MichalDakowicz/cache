import { useState, type FormEvent } from 'react';
import { Mark } from './Mark';
import type { ConnectState } from './useConnect';

export function ConnectScreen({ connect }: { connect: ConnectState }) {
  const [password, setPassword] = useState('');
  const connecting = connect.status === 'connecting';

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!connecting) void connect.submit(password);
  };

  return (
    <main className="screen">
      <div className="gate">
        <div className="gate-box">
          <div className="gate-mark">
            <Mark />
          </div>
          <h1 className="gate-title">Connect to your Cache</h1>
          <p className="gate-sub">
            Type your server&apos;s address and your password. You only do this once on this
            computer.
          </p>
          <form onSubmit={onSubmit}>
            <label className="field">
              <span className="label">Server</span>
              <input
                className="input mono"
                value={connect.server}
                placeholder="cache.example.com"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                onChange={(e) => connect.setServer(e.target.value)}
              />
              <span className="hint">The same address you open the web version on.</span>
            </label>
            <label className="field">
              <span className="label">Password</span>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <span className="hint error" hidden={!connect.wrongPassword}>
                That password doesn&apos;t match this instance.
              </span>
              <span className="hint error" hidden={!connect.unreachable}>
                Can&apos;t reach the server.
              </span>
              <span className="hint error" hidden={!connect.rateLimited}>
                Too many tries. Wait a minute.
              </span>
            </label>
            <button className="pill primary lg" type="submit" disabled={connecting}>
              {connecting ? (
                <>
                  <span className="spinner" />
                  Connecting
                </>
              ) : (
                'Connect'
              )}
            </button>
          </form>
          <p className="gate-foot">No account to make. One server, one password.</p>
        </div>
      </div>
    </main>
  );
}
