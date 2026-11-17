import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import type { ConfirmResult } from '@cache/core';
import { idleLockLine } from '../../lib/durationText';
import { reaskLine } from '../../lib/reask';
import type { LockState } from '../../lib/lockDecision';
import { useForeground } from '../../native/appState';
import { Field, Hint } from '../../ui/Field';
import { GateFrame } from '../../ui/GateFrame';
import { Pill } from '../../ui/Pill';

interface Props {
  state: Extract<LockState, { phase: 'locked' }>;
  days: number;
  /** The open policy is the fingerprint and this phone has one enrolled. */
  fingerprint: boolean;
  onPassword: (password: string) => Promise<ConfirmResult>;
  onBiometric: () => Promise<boolean>;
}

const FAILURE: Record<Exclude<ConfirmResult, 'ok'>, string> = {
  'wrong-password': "That password doesn't match this instance.",
  unreachable: "Can't reach the server.",
  'rate-limited': 'Too many tries. Wait a minute.',
};

/** Boards 07 and 08. Android's fingerprint prompt opens over this screen by itself. */
export function LockScreen({ state, days, fingerprint, onPassword, onBiometric }: Props) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Exclude<ConfirmResult, 'ok'> | null>(null);
  const [typing, setTyping] = useState(false);
  const foreground = useForeground();
  const prompting = useRef(false);
  const waiting = state.method === 'biometric' && !state.reask && fingerprint;

  const prompt = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    const ok = await onBiometric();
    prompting.current = false;
    // cancelled or refused: the password is the way in
    if (!ok) setTyping(true);
  }, [onBiometric]);

  // Back must not reach the screens behind the lock
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (waiting && !typing && foreground) void prompt();
  }, [waiting, typing, foreground, prompt]);

  const submit = async () => {
    if (busy || !password) return;
    const typed = password;
    setBusy(true);
    setPassword('');
    let r: ConfirmResult;
    try {
      r = await onPassword(typed);
    } catch (err) {
      setBusy(false);
      throw err;
    }
    if (r !== 'ok') {
      setBusy(false);
      setResult(r);
    }
  };

  const sub = state.reask
    ? reaskLine(days, fingerprint)
    : state.idle !== undefined
      ? idleLockLine(state.idle)
      : undefined;

  if (waiting && !typing) {
    return (
      <GateFrame title="Cache is locked" sub={sub} clearBottom={300}>
        <Pill label="Use password" variant="ghost" icon="lock" onPress={() => setTyping(true)} />
      </GateFrame>
    );
  }

  return (
    <GateFrame title="Cache is locked" sub={sub}>
      <Field
        placeholder="Password"
        secret
        autoFocus
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          setResult(null);
        }}
        onSubmitEditing={() => void submit()}
      >
        {result ? <Hint error>{FAILURE[result]}</Hint> : null}
      </Field>
      <Pill
        label="Unlock"
        variant="primary"
        size="lg"
        block
        busy={busy}
        onPress={() => void submit()}
      />
    </GateFrame>
  );
}
