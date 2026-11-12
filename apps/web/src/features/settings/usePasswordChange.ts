import { useCallback, useRef, useState } from 'react';
import { changePassword } from '@cache/core';
import { toast } from '../../lib/toast';
import { rememberPassword } from '../lock/passwordAt';
import {
  BROKEN_TEXT,
  SERVER_TEXT,
  canChange,
  changeFailure,
  type ChangeFailure,
} from './passwordChangeFlow';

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

  const submit = useCallback(async () => {
    if (inFlight.current) return;
    setChecked(true);
    if (!canChange(current, next, again)) return;
    inFlight.current = true;
    setFailure(null);
    setBusy(true);
    try {
      await changePassword(current, next);
    } catch (err) {
      const kind = changeFailure(err, navigator.onLine);
      if (kind === 'wrong-password') setFailure(kind);
      else toast(kind === 'broken' ? BROKEN_TEXT : SERVER_TEXT);
      inFlight.current = false;
      setBusy(false);
      return;
    }
    rememberPassword(Date.now());
    setCurrent('');
    setNext('');
    setAgain('');
    inFlight.current = false;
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
    leaveAgain: () => setChecked(true),
    submit,
  };
}
