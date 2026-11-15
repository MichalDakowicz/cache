import { useEffect } from 'react';
import { pushAndRefresh } from './pushPending';

/**
 * Chats answered on this computer while the server was away go to the server once it is back:
 * on opening Ask while online and whenever the connection returns. Lists then read again.
 */
export function useOfflinePush(offline: boolean): void {
  useEffect(() => {
    if (offline) return;
    void pushAndRefresh(true);
  }, [offline]);
}
