import { useEffect, useState } from 'react';
import { listPending, type Chat } from '@cache/core';

/**
 * The ids of the calls still waiting for an OK in this chat, read when a saved turn says it
 * waits; null until known (or when it cannot be read: the turn then still shows its card).
 */
export function usePendingIds(chat: Chat | null): ReadonlySet<string> | null {
  const id = chat?.id;
  const waiting = chat?.turns.some((t) => t.state === 'waiting') ?? false;
  const [ids, setIds] = useState<ReadonlySet<string> | null>(null);
  useEffect(() => {
    setIds(null);
    if (!id || !waiting) return;
    let live = true;
    listPending(id).then(
      (rows) => live && setIds(new Set(rows.map((r) => r.id))),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [id, waiting]);
  return ids;
}
