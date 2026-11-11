import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { SecretsGate } from './secretsStore';
import type { UnlockResult } from './secretsRules';
import { useRethrow } from './useRethrow';

/** The password field of the locked board: busy while checking, the reason it was refused. */
export function useSecretsLocked(gate: SecretsGate) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<Exclude<UnlockResult, 'ok'> | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const rethrow = useRethrow();
  const hidden = gate.restoring;

  // the field is disabled while checking, which drops focus: take it back whenever it frees up
  useEffect(() => {
    if (!hidden && !busy && !verifying) field.current?.focus();
  }, [hidden, busy, verifying]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    let r: UnlockResult;
    try {
      r = await gate.unlockWithPassword(password);
    } catch (err) {
      setBusy(false);
      return rethrow(err);
    }
    // on success the board unmounts; if the app locked meanwhile it stays, so it frees up either way
    setBusy(false);
    setPassword('');
    if (r !== 'ok') setResult(r);
  };

  const change = (value: string) => {
    setPassword(value);
    setResult(null);
  };

  /** A cancelled or failed check shows nothing: the button simply frees up again. */
  const hello = async () => {
    if (verifying) return;
    setVerifying(true);
    try {
      await gate.unlockWithBiometric();
    } catch {
      /* nothing to show */
    } finally {
      setVerifying(false);
    }
  };

  return { password, change, busy, verifying, result, submit, hello, field };
}
