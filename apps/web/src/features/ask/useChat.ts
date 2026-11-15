import { useEffect, useState } from 'react';
import { getChatWithPending, type Chat } from '@cache/core';
import { onChatStale } from './askRunStore';

export type ChatLoad = { chat: Chat | null; status: 'loading' | 'ready' | 'gone' | 'failed' };

/** The saved chat, with the turns answered on this computer that the server has not got yet. */
export function useChat(id: string): ChatLoad {
  const [load, setLoad] = useState<ChatLoad>({ chat: null, status: 'loading' });
  useEffect(() => {
    let live = true;
    setLoad({ chat: null, status: 'loading' });
    getChatWithPending(id).then(
      (chat) => live && setLoad({ chat, status: chat ? 'ready' : 'gone' }),
      () => live && setLoad({ chat: null, status: 'failed' }),
    );
    // a turn settled on another device or tab wins: read the chat again, without the loading state
    const off = onChatStale((stale) => {
      if (stale === id) {
        getChatWithPending(id).then(
          (chat) => live && chat && setLoad({ chat, status: 'ready' }),
          () => undefined,
        );
      }
    });
    return () => {
      live = false;
      off();
    };
  }, [id]);
  return load;
}
