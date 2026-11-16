import { useCallback, useRef, useState } from 'react';
import { confirmPasswordOrLocal, getClient, type CredentialFailure } from '@cache/core';
import { isOnline } from '../../native/network';
import { keyValue } from '../../native/storage';

/**
 * "Confirm it's you": the typed password lives in this state only, is cleared as soon as it has
 * been checked, and is never logged or stored.
 */
export function useConfirmPassword(onConfirmed: () => Promise<void>) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<CredentialFailure | null>(null);
  const inFlight = useRef(false);

  const type = useCallback((value: string) => {
    setFailure(null);
    setPassword(value);
  }, []);

  const submit = useCallback(async () => {
    if (inFlight.current || !password) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const { result } = await confirmPasswordOrLocal(getClient(), password, keyValue, !isOnline());
      setPassword('');
      if (result === 'ok') await onConfirmed();
      else setFailure(result);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [password, onConfirmed]);

  return { password, type, busy, failure, submit };
}
