import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { UnlockResult } from '@cache/core';
import type { SecretsGate } from './useSecretsGate';

type Failure = Exclude<UnlockResult, 'ok'>;

/**
 * The locked screen's password field and fingerprint prompt. `prompted` belongs to the section's
 * screen, so the prompt opens by itself only once per visit.
 */
export function useSecretsLocked(gate: SecretsGate, prompted: RefObject<boolean>) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Failure | null>(null);
  const checking = useRef(false);
  const prompting = useRef(false);
  const { method, ready, unlockWithBiometric, unlockWithPassword } = gate;

  /** A cancelled prompt shows nothing: both ways stay. */
  const fingerprint = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      await unlockWithBiometric();
    } catch {
      // nothing to show: the password is the other way in
    }
    prompting.current = false;
  }, [unlockWithBiometric]);

  useEffect(() => {
    if (method !== 'biometric' || !ready || prompted.current) return;
    prompted.current = true;
    void fingerprint();
  }, [method, ready, prompted, fingerprint]);

  const change = (value: string) => {
    if (checking.current) return;
    setPassword(value);
    setResult(null);
  };

  const submit = async () => {
    if (checking.current || !password) return;
    checking.current = true;
    setBusy(true);
    try {
      const r = await unlockWithPassword(password);
      if (r !== 'ok') setResult(r);
    } finally {
      // on success the screen goes; if Cache locked meanwhile it stays, so it frees up either way
      checking.current = false;
      setPassword('');
      setBusy(false);
    }
  };

  return { password, change, busy, result, submit, fingerprint };
}
