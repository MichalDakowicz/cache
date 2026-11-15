import { useEffect } from 'react';
import { pushOfflineChats } from '@cache/core';
import { emit, markSettled } from './askRunStore';

/**
 * Chats answered on this computer while the server was away go to the server once it is back:
 * on opening Ask while online and whenever the connection returns. Lists then read again.
 */
export function useOfflinePush(offline: boolean): void {
  useEffect(() => {
    if (offline) return;
    void pushOfflineChats().then((sent) => {
      if (sent === 0) return;
      markSettled();
      emit();
    });
  }, [offline]);
}
