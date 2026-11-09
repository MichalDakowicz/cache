import { useEffect, useState } from 'react';
import { serverHost } from '../../lib/serverHost';
import { disconnectThisDevice, useDeviceState } from '../lock/deviceStore';
import { Row } from './Row';

// same key the connect screen saves the address under
const SERVER_KEY = 'cache-server';

function savedServer(): string {
  try {
    return localStorage.getItem(SERVER_KEY) ?? '';
  } catch {
    return '';
  }
}

function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

export function ConnectionSection() {
  const server = savedServer();
  const { createdAt } = useDeviceState();
  const online = useOnline();
  const since = createdAt
    ? new Date(createdAt).toLocaleDateString('en', { month: 'short', day: 'numeric' })
    : null;

  return (
    <div className="set-group">
      <h2>Connection</h2>
      <Row
        title={<span className="mono">{server}</span>}
        hint={since ? `Connected since ${since}` : undefined}
      >
        <span className={online ? 'status' : 'status off'}>{online ? 'Online' : 'Offline'}</span>
      </Row>
      <Row
        title="Add a device"
        hint={
          <>
            On the phone or another computer, type{' '}
            <span className="mono">{serverHost(server)}</span> and your password.
          </>
        }
      />
      <Row
        title="Disconnect this computer"
        hint="Removes the local copy. Your notes stay on the server."
      >
        <button className="pill ghost warn" onClick={() => void disconnectThisDevice()}>
          Disconnect
        </button>
      </Row>
    </div>
  );
}
