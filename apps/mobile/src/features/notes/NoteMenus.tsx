import { useRef } from 'react';
import { View } from 'react-native';
import { menuHead, viewOfNote } from '@cache/core';
import { noteMenuRows, type MenuAction } from '../../lib/noteMenu';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { MENU_ROUND, MenuRows } from '../../ui/MenuRows';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';
import { CardPopover } from './CardPopover';
import { act, afterMenu } from './menuAct';
import { menus, type Origin } from './noteNav';
import { tint } from './noteActions';
import { TagPopover } from './TagPopover';
import { TintRow } from './TintRow';
import { useDocs } from '../docs/useDocs';
import { useNotes } from './useNotes';

/** The ⋯ menu of an open note (board 12), the long-press menu of a card (13) and Add tag…. */
export function NoteMenus() {
  const { sheet, popover, tag, docPopover } = useStore(menus);
  // every opening of Add tag… gets a fresh popover, so its field never keeps an earlier text
  const opens = useRef(0);
  const seen = useRef<typeof tag>(null);
  if (tag && tag !== seen.current) opens.current += 1;
  seen.current = tag;
  const { all, refused } = useNotes();
  const docs = useDocs();
  const open = all.find((n) => n.id === sheet) ?? null;
  const pressed =
    all.find((n) => n.id === popover?.id) ?? docs.all.find((d) => d.id === docPopover?.id) ?? null;
  const press = popover ?? docPopover;
  // the last note stays while the sheet slides away, so it does not empty on the way out
  const last = useRef(open);
  if (open) last.current = open;
  const shown = last.current;

  const pick = (action: MenuAction, row: Origin) => {
    if (!open) return;
    menus.set({ sheet: null });
    act(action, open, null, row);
    afterMenu(action, open.id);
  };

  return (
    <>
      <Sheet visible={open !== null} onClose={() => menus.set({ sheet: null })} label="Note menu">
        {shown ? (
          <View>
            <Txt
              size={12}
              tone="faint"
              numberOfLines={1}
              style={{ paddingHorizontal: space.s4, paddingTop: space.s2, paddingBottom: space.s1 }}
            >
              {menuHead(shown)}
            </Txt>
            <TintRow current={shown.tint} onPick={(t) => tint(shown, t)} />
            <MenuRows
              rows={noteMenuRows(shown, viewOfNote(shown), 'sheet', refused.has(shown.id))}
              height={48}
              rounded={MENU_ROUND.sheet}
              fontSize={14}
              onPick={pick}
            />
          </View>
        ) : null}
      </Sheet>
      <CardPopover
        note={pressed}
        from={press?.from ?? null}
        at={press?.at ?? null}
        onClose={() => menus.set({ popover: null, docPopover: null })}
      />
      <TagPopover key={opens.current} />
    </>
  );
}
