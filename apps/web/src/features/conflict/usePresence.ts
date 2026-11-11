import { useEffect, useState } from 'react';

/** Keeps the last value for `ms` after it goes null, so it can animate out. */
export function usePresence<T>(value: T | null, ms: number): { shown: T | null; closing: boolean } {
  const [kept, setKept] = useState<T | null>(value);
  useEffect(() => {
    if (value !== null) return setKept(value);
    const timer = setTimeout(() => setKept(null), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return { shown: value ?? kept, closing: value === null && kept !== null };
}
