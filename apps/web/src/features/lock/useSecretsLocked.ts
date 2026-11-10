import { useState, type FormEvent } from 'react';
import type { ConfirmResult } from '@cache/core';
import type { SecretsGate } from './secretsStore';
import { useRethrow } from './useRethrow';

/** The password field of the locked board: busy while checking, the reason it was refused. */
export function useSecretsLocked(gate: SecretsGate) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Exclude<ConfirmResult, 'ok'> | null>(null);
  const rethrow = useRethrow();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    let r: ConfirmResult;
    try {
      r = await gate.unlockWithPassword(password);
    } catch (err) {
      setBusy(false);
      return rethrow(err);
    }
    // on success the board unmounts: secrets are open
    if (r !== 'ok') {
      setBusy(false);
      setResult(r);
      setPassword('');
    }
  };

  const change = (value: string) => {
    setPassword(value);
    setResult(null);
  };

  return { password, change, busy, result, submit };
}
