import { useCallback, useEffect, useState } from 'react';
import {
  getClient,
  normaliseServerAddress,
  onSignedOut,
  restoreSession,
  signIn,
} from '@cache/core';
import { ownServerAddress } from '../../lib/ownServer';
import { isLeaving, setLockState } from '../lock/lockStore';
import { passwordTyped } from '../lock/passwordAt';

const SERVER_KEY = 'cache-server';

export interface ConnectState {
  status: 'checking' | 'idle' | 'connecting' | 'connected';
  server: string;
  wrongPassword: boolean;
  unreachable: boolean;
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

  useEffect(() => {
    const saved = storedServer();
    if (!saved) {
      setStatus('idle');
      return;
    }
    void restoreSession(saved).then((client) => setStatus(client ? 'connected' : 'idle'));
  }, []);

  // a lost session (expired, revoked, signed out in another tab) puts Connect over the app
  useEffect(() => {
    if (status !== 'connected') return;
    return onSignedOut(getClient(), () => {
      if (isLeaving()) return;
      setLockState({ phase: 'signed-out' });
      setStatus('idle');
    });
  }, [status]);

  const setServer = useCallback((value: string) => {
    setServerValue(value);
    setWrongPassword(false);
    setUnreachable(false);
  }, []);

  const submit = useCallback(
    async (password: string) => {
      const address = normaliseServerAddress(server);
      setWrongPassword(false);
      if (!address) return setUnreachable(true);
      setUnreachable(false);
      setStatus('connecting');
      const result = await signIn(address, password);
      if (result.ok) {
        try {
          localStorage.setItem(SERVER_KEY, address);
        } catch {
          /* session still holds for this tab */
        }
        passwordTyped(Date.now());
        setStatus('connected');
        return;
      }
      setWrongPassword(result.reason === 'wrong-password');
      setUnreachable(result.reason === 'unreachable');
      setStatus('idle');
    },
    [server],
  );

  return { status, server, wrongPassword, unreachable, setServer, submit };
}
