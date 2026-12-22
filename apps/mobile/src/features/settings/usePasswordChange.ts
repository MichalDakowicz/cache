import { useCallback, useRef, useState } from 'react';
import { changePassword, savePasswordAt } from '@cache/core';
import {
  BROKEN_TEXT,
  SERVER_TEXT,
  canChange,
  changeFailure,
  type ChangeFailure,
} from '../../lib/passwordChange';
import { nativeArgon2Ok } from '../../boot';
import { isOnline } from '../../native/network';
import { keyValue } from '../../native/storage';
import { toast } from '../../ui/Toast';
import { forgetSecrets } from '../secrets/forget';

/**
 * The passwords live in this state only: never stored, logged or toasted, and gone when the
 * sheet is.
 */
export function usePasswordChange(onDone: () => void) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  // the mismatch shows once the second field was left or Change was pressed
  const [checked, setChecked] = useState(false);
  const [failure, setFailure] = useState<ChangeFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const typeCurrent = useCallback((value: string) => {
    setFailure(null);
    setCurrent(value);
  }, []);

  /** A generated password fills the first new-password field only, like the web. */
  const fillGenerated = useCallback((value: string) => setNext(value), []);

  const submit = useCallback(async () => {
    if (inFlight.current) return;
    setChecked(true);
    if (!canChange(current, next, again)) return;
    inFlight.current = true;
    setFailure(null);
    setBusy(true);
    try {
      // a native Argon2id that differs from the reference would wrap the data key with another key
      if (!(await nativeArgon2Ok())) throw new Error('argon2 self-test failed');
      await changePassword(current, next);
    } catch (err) {
      const kind = changeFailure(err, isOnline());
      if (kind === 'wrong-password') setFailure(kind);
      else toast(kind === 'broken' ? BROKEN_TEXT : SERVER_TEXT);
      inFlight.current = false;
      setBusy(false);
      return;
    }
    savePasswordAt(keyValue, Date.now());
    forgetSecrets();
    setCurrent('');
    setNext('');
    setAgain('');
    inFlight.current = false;
    setBusy(false);
    toast('Password changed');
    onDone();
  }, [current, next, again, onDone]);

  return {
    current,
    next,
    again,
    checked,
    failure,
    busy,
    typeCurrent,
    setNext,
    setAgain,
    fillGenerated,
    leaveAgain: () => setChecked(true),
    submit,
  };
}
