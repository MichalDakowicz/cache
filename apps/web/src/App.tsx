import { useEffect, useLayoutEffect, useRef } from 'react';
import './styles.ui.css';
import './styles.shell.css';
import './styles.notes.css';
import './styles.notes.cards.css';
import './styles.notes.tints.css';
import './styles.notes.sheet.css';
import './styles.docs.css';
import './styles.docs.inline.css';
import './styles.images.css';
import './styles.viewer.css';
import './styles.settings.css';
import './styles.settings.tools.css';
import { ConnectScreen } from './features/connect/ConnectScreen';
import { useConnect } from './features/connect/useConnect';
import { LockGate } from './features/lock/LockGate';
import { useLockState } from './features/lock/lockStore';
import { Shell } from './features/shell/Shell';
import { serverHost } from './lib/serverHost';
import { applyTheme, themePreference } from './lib/theme';
import { toast } from './lib/toast';
import { ToastHost } from './ui/Toast';
// after every component import, so the base CSS of every screen is already in and these win on equal specificity
import './styles.narrow.css';
import './styles.narrow.layers.css';
import './styles.narrow.touch.css';

export function App() {
  const connect = useConnect();
  const before = useRef(connect.status);
  const signedOut = useLockState().phase === 'signed-out';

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
      {(connect.status === 'connected' || signedOut) && (
        <LockGate>
          <Shell />
        </LockGate>
      )}
      {(connect.status === 'idle' || connect.status === 'connecting') &&
        (signedOut ? (
          <div className="lock-gate">
            <ConnectScreen connect={connect} />
          </div>
        ) : (
          <ConnectScreen connect={connect} />
        ))}
      <ToastHost />
    </>
  );
}
