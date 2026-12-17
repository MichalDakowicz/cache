import { useEffect, useState } from 'react';

/** True once `active` has held for `ms`; false the moment it ends. Spares fast checks a flash. */
export function useAfterDelay(active: boolean, ms = 150): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!active) {
      setLate(false);
      return;
    }
    const t = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(t);
  }, [active, ms]);
  return late;
}
