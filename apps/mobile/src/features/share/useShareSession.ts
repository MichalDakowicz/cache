import { useEffect, useLayoutEffect } from 'react';
import { shareIn } from '../../../modules/share-in';
import { useStore } from '../../lib/store';
import { onAppState } from '../../native/appState';
import { biometricAvailable } from '../../native/biometric';
import { shareFetch } from '../../lib/timedFetch';
import { restoreKept, savedServer } from '../connect/useConnect';
import { sessionStore } from '../connect/sessionStore';
import { deviceStore } from '../device/deviceState';
import { checkLock } from '../lock/useLock';
import { startSync } from '../sync/syncInstance';
import { closeOnSignOut } from './closeOnSignOut';

/** Signed in already, or restores the kept session; with none, Cache itself opens on Connect. */
async function connect(): Promise<void> {
  const { status } = sessionStore.get();
  if (status === 'connected') return;
  const saved = status === 'checking' ? savedServer() : null;
  const client = saved ? (await restoreKept(saved, shareFetch)).client : null;
  if (client) sessionStore.set({ status: 'connected' });
  // the share is dropped
  else await shareIn.openApp();
}

/**
 * What the share window needs before its card: a session, the lock decided by the app's own rules,
 * and the sync engine, which is the app's own when it is running. Returns whether it is signed in.
 */
export function useShareSession(): boolean {
  const connected = useStore(sessionStore).status === 'connected';

  useEffect(() => void connect().catch(() => shareIn.openApp()), []);
  useEffect(() => closeOnSignOut(sessionStore, () => void shareIn.close()), []);

  useLayoutEffect(() => {
    if (!connected) return;
    const stopSync = startSync();
    const check = () => checkLock();
    check();
    void biometricAvailable().then((available) =>
      deviceStore.set({ biometricAvailable: available }),
    );
    const shared = shareIn.addListener('onShare', check);
    const stopState = onAppState((active) => active && check());
    return () => {
      shared.remove();
      stopState();
      stopSync();
    };
  }, [connected]);

  return connected;
}
