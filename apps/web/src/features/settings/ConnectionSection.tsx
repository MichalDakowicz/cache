import { useEffect, useState } from 'react';
import { serverHost } from '../../lib/serverHost';
import { useDeviceState } from '../lock/deviceStore';
import { useSyncStatus } from '../sync/useSyncStatus';
import { connectionHint, disconnectHint } from './connectionText';
import { DisconnectSheet } from './DisconnectSheet';
import { qrAddress } from './qrAddress';
import { Row } from './Row';
import { ShowQr } from './ShowQr';
import { useDisconnect } from './useDisconnect';

// same key the connect screen saves the address under
const SERVER_KEY = 'cache-server';
// "synced 5 min ago" should not go stale while Settings stays open
const TICK_MS = 30_000;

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

function useNow(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function ConnectionSection() {
  const server = savedServer();
  const { createdAt } = useDeviceState();
  const { status, waiting } = useSyncStatus();
  const online = useOnline();
  const now = useNow();
  const disconnect = useDisconnect();
  const offline = status.offline || !online;
  const hint = connectionHint({
    since: createdAt,
    offline,
    lastSyncedAt: status.lastSyncedAt,
    now,
  });

  return (
    <div className="set-group">
      <h2>Connection</h2>
      <Row title={<span className="mono">{server}</span>} hint={hint}>
        <span className={offline ? 'status off' : 'status'}>{offline ? 'Offline' : 'Online'}</span>
      </Row>
      <Row
        title="Add a device"
        hint={
          <>
            On the phone or another computer, type{' '}
            <span className="mono">{serverHost(server)}</span> and your password. Or scan the code.
          </>
        }
      >
        <ShowQr address={qrAddress(server)} />
      </Row>
      <Row title="Disconnect this computer" hint={disconnectHint(waiting ?? 0)}>
        <button
          className="pill ghost warn"
          disabled={waiting === null}
          onClick={() => void disconnect.request()}
        >
          Disconnect
        </button>
      </Row>
      {disconnect.shown && (
        <DisconnectSheet
          edits={disconnect.shown.edits}
          items={disconnect.shown.items}
          closing={disconnect.closing}
          onCopy={() => void disconnect.copy()}
          onCancel={disconnect.cancel}
          onDisconnect={disconnect.confirm}
        />
      )}
    </div>
  );
}
