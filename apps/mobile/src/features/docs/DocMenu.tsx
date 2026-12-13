import { useRef } from 'react';
import { View } from 'react-native';
import type { Doc } from '@cache/core';
import { docMenuRows, type DocMenuAction } from '../../lib/docMenu';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { MENU_ROUND, MenuRows } from '../../ui/MenuRows';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';
import { menus, type Origin } from '../notes/noteNav';
import { actDoc, afterDocMenu } from './docMenuAct';
import { useDocs } from './useDocs';

/** Board 30: the ⋯ menu of an open doc, a bottom sheet with the web's doc rows. */
export function DocMenu() {
  const { docSheet } = useStore(menus);
  const { all, refused } = useDocs();
  const open = all.find((d) => d.id === docSheet) ?? null;
  // the last doc stays while the sheet slides away, so it does not empty on the way out
  const last = useRef<Doc | null>(open);
  if (open) last.current = open;
  const shown = last.current;

  const pick = (action: DocMenuAction, from: Origin) => {
    if (!open) return;
    menus.set({ docSheet: null });
    actDoc(action, open, from);
    afterDocMenu(action, open.id);
  };

  return (
    <Sheet visible={open !== null} onClose={() => menus.set({ docSheet: null })} label="Doc menu">
      {shown ? (
        <View>
          <Txt
            size={12}
            tone="faint"
            numberOfLines={1}
            style={{ paddingHorizontal: space.s4, paddingTop: space.s2, paddingBottom: space.s1 }}
          >
            {shown.title}
          </Txt>
          <MenuRows
            rows={docMenuRows(
              shown,
              shown.trashedAt ? 'trash' : 'notes',
              'sheet',
              refused.has(shown.id),
            )}
            height={48}
            rounded={MENU_ROUND.sheet}
            fontSize={14}
            onPick={(action, from) => pick(action as DocMenuAction, from)}
          />
        </View>
      ) : null}
    </Sheet>
  );
}
