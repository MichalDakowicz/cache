import { useCallback, useEffect, useState } from 'react';
import {
  deleteChat,
  listChats,
  listKept,
  renameChat,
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
      setChats(lastChats);
    } catch {
      // offline: the last list stays
    }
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
    void renameChat(id, next).catch(() => refresh());
  };

  const remove = (id: string) => {
    setChats((all) => all.filter((c) => c.id !== id));
    discardChatRuns(id);
    forgetAbout(id);
    void deleteChat(id).then(
      () => toast('Chat deleted'),
      () => refresh(),
    );
  };

  return { chats, kept, editing, startEditing: setEditing, rename, remove };
}
