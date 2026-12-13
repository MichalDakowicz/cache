import { useMemo } from 'react';
import { menus, openDoc } from '../notes/noteNav';
import type { DocCardHandlers } from './DocCard';

/** A tap opens the doc from its card; a long press opens the card's menu from the finger. */
export function useDocCardHandlers(): DocCardHandlers {
  return useMemo(
    () => ({
      onOpen: (doc, from) => openDoc(doc.id, from),
      onMenu: (doc, from, at) => menus.set({ docPopover: { id: doc.id, from, at } }),
    }),
    [],
  );
}
