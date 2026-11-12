import { useCallback, useRef, useState } from 'react';
import type { CredentialFailure } from '@cache/core';
import { checkPasswordHere } from '../lock/confirmHere';
import { useRethrow } from '../lock/useRethrow';

/**
 * "Confirm it's you": the typed password lives in this state only, is cleared as soon as it has
 * been checked, and is never logged or stored.
 */
export function useConfirmPassword(onConfirmed: () => Promise<void>) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<CredentialFailure | null>(null);
  const rethrow = useRethrow();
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
      const { result } = await checkPasswordHere(password);
      setPassword('');
      if (result === 'ok') await onConfirmed();
      else {
        setFailure(result);
        inFlight.current = false;
        setBusy(false);
      }
    } catch (err) {
      inFlight.current = false;
      setBusy(false);
      rethrow(err);
    }
  }, [password, onConfirmed, rethrow]);

  return { password, type, busy, failure, submit };
}
