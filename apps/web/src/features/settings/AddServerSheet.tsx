import { useId } from 'react';
import { SheetFrame } from '../conflict/SheetFrame';
import { SecretsLockForm } from '../lock/SecretsLockForm';
import { PasswordField } from './PasswordField';
import { useAddServer } from './useAddServer';

interface Props {
  closing: boolean;
  onClose: () => void;
}

/** Add a server: name, address, optional token. The error line keeps its place so nothing shifts. */
export function AddServerSheet({ closing, onClose }: Props) {
  const a = useAddServer(onClose);
  const nameId = useId();
  const addrId = useId();
  const errId = useId();
  const cancel = () => {
    if (!a.busy) onClose();
  };

  return (
    <SheetFrame label="Add a server" closing={closing} onDismiss={cancel}>
      {a.unlocking ? (
        <div className="pw-sheet">
          <h2>Add a server</h2>
          <SecretsLockForm gate={a.gate} />
          <div className="sheet-foot">
            <span className="grow" />
            <button className="pill ghost" type="button" onClick={a.cancelUnlock}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <form className="pw-sheet" aria-busy={a.busy} onSubmit={(e) => void a.submit(e)}>
          <h2>Add a server</h2>
          <div className="field">
            <label className="label" htmlFor={nameId}>
              Name
            </label>
            <input
              className="input"
              id={nameId}
              placeholder="homeserver"
              autoComplete="off"
              spellCheck={false}
              value={a.name}
              onChange={(e) => a.setName(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor={addrId}>
              Address
            </label>
            <input
              className="input mono"
              id={addrId}
              placeholder="https://… or http://192.168.…/mcp"
              autoComplete="off"
              spellCheck={false}
              aria-describedby={errId}
              aria-invalid={a.failed || undefined}
              value={a.url}
              onChange={(e) => a.setUrl(e.target.value)}
            />
            <p
              className={a.failed ? 'hint error' : 'hint'}
              id={errId}
              role={a.failed ? 'alert' : undefined}
            >
              {a.failed ? "Couldn't reach this address." : ' '}
            </p>
          </div>
          <PasswordField
            label="Token"
            autoComplete="off"
            placeholder="Optional"
            value={a.token}
            onChange={a.setToken}
          >
            <p className="hint">
              Stored encrypted like your passwords. Sent only when a chat calls this server.
            </p>
          </PasswordField>
          <div className="sheet-foot">
            <span className="grow" />
            <button className="pill ghost" type="button" disabled={a.busy} onClick={cancel}>
              Cancel
            </button>
            <button className="pill primary" type="submit" disabled={!a.ready}>
              Connect
            </button>
          </div>
        </form>
      )}
    </SheetFrame>
  );
}
