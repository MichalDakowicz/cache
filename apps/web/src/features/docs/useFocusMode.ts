import { useEffect, useState } from 'react';
import { useAppEvent } from '../../lib/appEvents';

/** F turns focus mode on and off, Escape leaves it (with focus mode off, Escape ends editing instead). It is a class on the body so the shell can fade too. */
export function useFocusMode(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    document.body.classList.toggle('focus', on);
    return () => document.body.classList.remove('focus');
  }, [on]);
  useAppEvent('focus', () => setOn((now) => !now));
  useAppEvent('escape', () => {
    if (on) return setOn(false);
    const at = document.activeElement;
    if (at instanceof HTMLElement && at.closest('.prose')) at.blur();
  });
  return [on, setOn];
}
