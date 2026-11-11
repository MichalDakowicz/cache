import { useCallback, useEffect, useState } from 'react';
import {
  forgetDevice,
  getClient,
  normaliseServerAddress,
  onSignedOut,
  restoreSession,
  signIn,
} from '@cache/core';
import { ownServerAddress } from '../../lib/ownServer';
import { clearAllDrafts } from '../docs/draft';
import { syncAfterAuth } from '../lock/deviceStore';
import { forgetDeviceKey } from '../lock/deviceKey';
import { isLeaving, lockState, setLockState } from '../lock/lockStore';
import { passwordTyped } from '../lock/passwordAt';
import { wipeLocalCopy } from '../sync/syncInstance';
import { useRethrow } from '../lock/useRethrow';

const SERVER_KEY = 'cache-server';

export interface ConnectState {
  status: 'checking' | 'idle' | 'connecting' | 'connected';
  server: string;
  wrongPassword: boolean;
  unreachable: boolean;
  rateLimited: boolean;
  setServer: (value: string) => void;
  submit: (password: string) => Promise<void>;
}

function storedServer(): string | null {
  try {
    return localStorage.getItem(SERVER_KEY);
  } catch {
    return null;
  }
}

export function useConnect(): ConnectState {
  const [status, setStatus] = useState<ConnectState['status']>('checking');
  const [server, setServerValue] = useState(() => storedServer() ?? ownServerAddress(location));
  const [wrongPassword, setWrongPassword] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);
  const rethrow = useRethrow();

  useEffect(() => {
    const saved = storedServer();
    if (!saved) {
      setStatus('idle');
      return;
    }
    void restoreSession(saved).then(async (result) => {
      if (result.client) return setStatus('connected');
      // not asking the server (offline) keeps the copy, the drafts and the key for the next try
      if (result.reason === 'unreachable') return setStatus('idle');
      // the phase never reaches 'signed-out' here, so the kept key goes now; a refused session
      // also takes the copy and the drafts, so no old queue is pushed after the next sign-in
      if (result.reason === 'refused') {
        clearAllDrafts();
        await wipeLocalCopy().catch(() => undefined);
      }
      await forgetDeviceKey().catch(() => undefined);
      setStatus('idle');
    });
  }, []);

  // a lost session (expired, revoked, signed out in another tab) puts Connect over the app
  useEffect(() => {
    if (status !== 'connected') return;
    return onSignedOut(getClient(), () => {
      if (isLeaving()) return;
      // whoever signs in next must not find this copy or its drafts: they go before the gate shows
      clearAllDrafts();
      void wipeLocalCopy();
      setLockState({ phase: 'signed-out' });
      setStatus('idle');
    });
  }, [status]);

  const setServer = useCallback((value: string) => {
    setServerValue(value);
    setWrongPassword(false);
    setUnreachable(false);
    setRateLimited(false);
  }, []);

  const submit = useCallback(
    async (password: string) => {
      const address = normaliseServerAddress(server);
      setWrongPassword(false);
      setRateLimited(false);
      if (!address) return setUnreachable(true);
      setUnreachable(false);

      // a key kept for another server (or for none) opens nothing here
      if (address !== storedServer()) await forgetDeviceKey();

      // the signed-out gate keeps the app (and its unsaved work) mounted over the old client
      const gate = lockState().phase === 'signed-out';
      if (gate && address !== storedServer()) {
        // another instance: never let pending saves reach it; start the normal sign-in instead
        forgetDevice(localStorage);
        try {
          localStorage.setItem(SERVER_KEY, address);
        } catch {
          /* the sign-in screen then shows the old address */
        }
        return location.reload();
      }

      setStatus('connecting');
      let result;
      try {
        result = await signIn(address, password, gate ? { reuse: getClient() } : {});
      } catch (err) {
        setStatus('idle');
        return rethrow(err);
      }
      if (result.ok) {
        try {
          localStorage.setItem(SERVER_KEY, address);
        } catch {
          /* session still holds for this tab */
        }
        await syncAfterAuth();
        passwordTyped(Date.now());
        setStatus('connected');
        return;
      }
      setWrongPassword(result.reason === 'wrong-password');
      setUnreachable(result.reason === 'unreachable');
      setRateLimited(result.reason === 'rate-limited');
      setStatus('idle');
    },
    [server, rethrow],
  );

  return { status, server, wrongPassword, unreachable, rateLimited, setServer, submit };
}
