import { useEffect, useMemo, useState } from 'react';
import { searchChats } from '@cache/core';
import { chatEntries } from '../../lib/palette';
import type { PaletteEntry } from '../../lib/palette';
import type { ChatSummary } from '@cache/core';

const DEBOUNCE_MS = 150;

/** Saved chats whose title matches the Ctrl K query: up to 3. Offline there are none to show. */
export function useChatPalette(open: boolean, query: string): PaletteEntry[] {
  const [found, setFound] = useState<ChatSummary[]>([]);
  const q = query.trim();
  useEffect(() => {
    if (!open || !q) {
      setFound([]);
      return;
    }
    // the last answer stays until the next one lands, so the group does not blink away
    let live = true;
    const timer = setTimeout(() => {
      searchChats(q, 3).then(
        (rows) => live && setFound(rows),
        () => undefined,
      );
    }, DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [open, q]);
  return useMemo(() => chatEntries(found, q), [found, q]);
}
