import { useEffect } from 'react';

/** Calls `retry` as soon as the network comes back or the tab becomes visible again. */
export function useRetryTriggers(retry: () => void): void {
  useEffect(() => {
    const visible = () => {
      if (document.visibilityState === 'visible') retry();
    };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [retry]);
}
