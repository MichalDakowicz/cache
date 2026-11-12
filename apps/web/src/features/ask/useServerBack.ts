import { useEffect, useState } from 'react';
import { aiStatus } from '@cache/core';

const RECHECK_MS = 15_000;

/**
 * Whether the server can be asked again, for a question that is waiting. Offline is never back;
 * online, the server's own word that Ollama answers decides, checked now and every few seconds.
 */
export function useServerBack(offline: boolean, waiting: boolean): boolean {
  const [reachable, setReachable] = useState(false);
  useEffect(() => {
    if (offline || !waiting) {
      setReachable(false);
      return;
    }
    let live = true;
    const check = () =>
      aiStatus().then(
        (s) => live && setReachable(s.reachable),
        () => live && setReachable(false),
      );
    void check();
    const timer = setInterval(() => void check(), RECHECK_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [offline, waiting]);
  return !offline && reachable;
}
