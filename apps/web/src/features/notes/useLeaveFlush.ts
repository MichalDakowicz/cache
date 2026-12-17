import { useEffect } from 'react';
import type { PendingSaver } from './pendingSaver';

/** Writes what is pending to the queue when the page is hidden or goes away. */
export function useLeaveFlush(pending: PendingSaver): void {
  useEffect(() => {
    const flushNow = () => pending.leave();
    const hidden = () => document.visibilityState === 'hidden' && flushNow();
    addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [pending]);
}
