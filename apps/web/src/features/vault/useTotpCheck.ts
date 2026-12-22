import { useEffect, useState } from 'react';
import { isSavableTotp } from '@cache/core';

/**
 * Whether the typed key makes a code, checked as it changes. The error is held back until the
 * field has been left (or a save was refused), so a half-typed link is not scolded.
 */
export function useTotpCheck(value: string) {
  const [bad, setBad] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    let stale = false;
    void isSavableTotp(value).then((ok) => !stale && setBad(!ok));
    return () => {
      stale = true;
    };
  }, [value]);

  return { error: touched && bad, touch: () => setTouched(true) };
}
