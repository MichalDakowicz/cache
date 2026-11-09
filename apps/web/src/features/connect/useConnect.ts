import { useCallback, useEffect, useState } from 'react';
import { normaliseServerAddress, restoreSession, signIn } from '@cache/core';
import { ownServerAddress } from '../../lib/ownServer';

const SERVER_KEY = 'cache-server';

export interface ConnectState {
  status: 'checking' | 'idle' | 'connecting' | 'connected';
  server: string;
  wrongPassword: boolean;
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

  useEffect(() => {
    const saved = storedServer();
    if (!saved) {
      setStatus('idle');
      return;
    }
    void restoreSession(saved).then((client) => setStatus(client ? 'connected' : 'idle'));
  }, []);

  const setServer = useCallback((value: string) => {
    setServerValue(value);
    setWrongPassword(false);
  }, []);

  const submit = useCallback(
    async (password: string) => {
      const address = normaliseServerAddress(server);
      if (!address) return;
      setWrongPassword(false);
      setStatus('connecting');
      const result = await signIn(address, password);
      if (result.ok) {
        try {
          localStorage.setItem(SERVER_KEY, address);
        } catch {
          /* session still holds for this tab */
        }
        setStatus('connected');
        return;
      }
      setWrongPassword(result.reason === 'wrong-password');
      setStatus('idle');
    },
    [server],
  );

  return { status, server, wrongPassword, setServer, submit };
}
