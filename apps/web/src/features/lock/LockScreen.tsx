import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ConfirmResult } from '@cache/core';
import { Mark } from '../connect/Mark';
import { idleLockLine } from '../settings/durationText';
import { Spinner } from '../../ui/Spinner';
import { useAfterDelay } from '../../ui/useAfterDelay';
import type { LockState } from './lockStore';
import { reaskText } from './reaskText';
import { useRethrow } from './useRethrow';

interface Props {
  state: Extract<LockState, { phase: 'locked' }>;
  days: number;
  /** The open policy is biometrics and this device has it enrolled. */
  biometric: boolean;
  onPassword: (password: string) => Promise<ConfirmResult>;
  onBiometric: () => Promise<boolean>;
}

/** Nothing outside the lock screen may react to keys while it is up. */
function useKeyBlock(): void {
  useEffect(() => {
    const block = (e: KeyboardEvent) => {
      if (!(e.target instanceof Element && e.target.closest('.lock-gate'))) e.stopPropagation();
    };
    window.addEventListener('keydown', block, true);
    return () => window.removeEventListener('keydown', block, true);
  }, []);
}

export function LockScreen({ state, days, biometric, onPassword, onBiometric }: Props) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Exclude<ConfirmResult, 'ok'> | null>(null);
  const rethrow = useRethrow();
  const field = useRef<HTMLInputElement>(null);
  const spinning = useAfterDelay(busy);
  useKeyBlock();
  // after a frame, so the keypress that opened the lock (L) does not land in the field
  useEffect(() => {
    const frame = requestAnimationFrame(() => field.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    let r: ConfirmResult;
    try {
      r = await onPassword(password);
    } catch (err) {
      setBusy(false);
      return rethrow(err);
    }
    if (r !== 'ok') {
      setBusy(false);
      setResult(r);
      setPassword('');
    }
  };

  return (
    <div className="lock-gate" role="dialog" aria-modal="true" aria-label="Cache is locked">
      <div className="gate">
        <div className="gate-box">
          <div className="gate-mark">
            <Mark />
          </div>
          <h1 className="gate-title">Cache is locked</h1>
          {state.reask && <p className="gate-sub">{reaskText(days, biometric)}</p>}
          {state.idle !== undefined && <p className="gate-sub">{idleLockLine(state.idle)}</p>}
          <form onSubmit={submit} aria-busy={busy}>
            <label className="field">
              <input
                className="input"
                type="password"
                placeholder="Password"
                aria-label="Password"
                autoComplete="current-password"
                ref={field}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setResult(null);
                }}
              />
              <span className="hint error" hidden={result !== 'wrong-password'}>
                That password doesn&apos;t match this instance.
              </span>
              <span className="hint error" hidden={result !== 'unreachable'}>
                Can&apos;t reach the server.
              </span>
              <span className="hint error" hidden={result !== 'rate-limited'}>
                Too many tries. Wait a minute.
              </span>
            </label>
            <button className="pill primary lg" type="submit" disabled={busy}>
              {spinning && <Spinner />}
              Unlock
            </button>
            {state.method === 'biometric' && !state.reask && biometric && (
              <button className="pill ghost" type="button" onClick={() => void onBiometric()}>
                Use biometrics
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
