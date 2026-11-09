import { useEffect, useLayoutEffect, useRef } from 'react';
import './styles.ui.css';
import './styles.shell.css';
import './styles.notes.css';
import './styles.docs.css';
import './styles.settings.css';
import { ConnectScreen } from './features/connect/ConnectScreen';
import { useConnect } from './features/connect/useConnect';
import { LockGate } from './features/lock/LockGate';
import { Shell } from './features/shell/Shell';
import { serverHost } from './lib/serverHost';
import { applyTheme, themePreference } from './lib/theme';
import { toast } from './lib/toast';
import { ToastHost } from './ui/Toast';

export function App() {
  const connect = useConnect();
  const before = useRef(connect.status);

  useLayoutEffect(() => applyTheme(themePreference()), []);

  // only a sign-in says it; a restored session just opens
  useEffect(() => {
    if (before.current === 'connecting' && connect.status === 'connected') {
      toast(`Connected to ${serverHost(connect.server)}`);
    }
    before.current = connect.status;
  }, [connect.status, connect.server]);

  return (
    <>
      {connect.status === 'connected' && (
        <LockGate>
          <Shell />
        </LockGate>
      )}
      {(connect.status === 'idle' || connect.status === 'connecting') && (
        <ConnectScreen connect={connect} />
      )}
      <ToastHost />
    </>
  );
}
