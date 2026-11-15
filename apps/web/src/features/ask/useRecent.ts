import { useCallback, useEffect, useState } from 'react';
import {
  deleteChat,
  dropPending,
  listChats,
  listKept,
  renamePending,
  renameChat,
  withPendingChats,
  type ChatSummary,
  type KeptQuestion,
} from '@cache/core';
import { toast } from '../../lib/toast';
import { forgetAbout } from './askActions';
import { discardChatRuns, useSettled } from './askRuns';

const RECENT = 5;

/** The last list that loaded, so the page opened offline still shows the chats. */
let lastChats: ChatSummary[] = [];

/** The 5 newest chats, refreshed when an answer finishes; rename and delete act on the list at once. */
export function useRecent() {
  const settled = useSettled();
  const [chats, setChats] = useState<ChatSummary[]>(lastChats);
  const [kept, setKept] = useState<KeptQuestion[]>([]);
  const [editing, setEditing] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setKept(listKept().reverse());
    try {
      lastChats = await listChats(RECENT);
    } catch {
      // offline: the last list stays
    }
    // chats answered on this computer show until the server has them
    setChats(withPendingChats(lastChats, RECENT));
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh, settled]);

  const rename = (id: string, title: string) => {
    setEditing(null);
    const next = title.trim();
    const old = chats.find((c) => c.id === id);
    if (!next || !old || next === old.title) return;
    setChats((all) => all.map((c) => (c.id === id ? { ...c, title: next } : c)));
    renamePending(id, next);
    void renameChat(id, next).catch(() => refresh());
  };

  const remove = (id: string) => {
    setChats((all) => all.filter((c) => c.id !== id));
    discardChatRuns(id);
    forgetAbout(id);
    dropPending(id);
    void deleteChat(id).then(
      () => toast('Chat deleted'),
      () => refresh(),
    );
  };

  return { chats, kept, editing, startEditing: setEditing, rename, remove };
}
