import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, View, useWindowDimensions } from 'react-native';
import { menuHead, viewOfNote, type Doc, type Note } from '@cache/core';
import { isNote } from '../../lib/gridEntries';
import { docMenuRows, type DocMenuAction } from '../../lib/docMenu';
import { noteMenuRows, type MenuAction, type MenuRow } from '../../lib/noteMenu';
import { useStore } from '../../lib/store';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { MENU_ROUND, MenuRows } from '../../ui/MenuRows';
import { easeIn, easeOut, HIDE_MS, SHOW_MS, useCalm } from '../../ui/motion';
import { Txt } from '../../ui/Txt';
import { useInsets } from '../../ui/insets';
import { useForeground } from '../../native/appState';
import { lockStore } from '../lock/lockStore';
import { DocCard } from '../docs/DocCard';
import { actDoc } from '../docs/docMenuAct';
import { act } from './menuAct';
import { useDocs } from '../docs/useDocs';
import { useNotes } from './useNotes';
import { NoteCard } from './NoteCard';
import type { Origin } from './noteNav';

const WIDTH = 232;
const MARGIN = space.s2;
const ROW = 44;
const HEAD = 32;
const NOOP = () => undefined;

const useStyles = makeStyles(({ c }) => ({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  menu: {
    position: 'absolute',
    width: WIDTH,
    padding: space.s1,
    borderRadius: radius.r2,
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.lineHi,
    elevation: 12,
  },
  lift: { position: 'absolute', elevation: 12 },
}));

/**
 * The long-press menu (board 13): small, like right-click. The pressed card lifts above the
 * scrim as a copy of itself and the menu grows from the finger.
 */
export function CardPopover({
  note,
  from,
  at,
  onClose,
}: {
  /** The pressed card's note or doc. */
  note: Note | Doc | null;
  from: Origin | null;
  at: { x: number; y: number } | null;
  onClose: () => void;
}) {
  const s = useStyles();
  const { refused } = useNotes();
  const docs = useDocs();
  const { width, height } = useWindowDimensions();
  const insets = useInsets();
  const calm = useCalm();
  const progress = useRef(new Animated.Value(0)).current;
  const locked = useStore(lockStore).state.phase !== 'open';
  // the app switcher's thumbnail would show this Modal window: nothing of it stays in the background
  const foreground = useForeground();
  const [kept, setKept] = useState<{
    note: Note | Doc;
    from: Origin;
    at: { x: number; y: number };
  }>();
  const away = locked || !foreground;
  const current = note && from && at && !away ? { note, from, at } : null;
  const visible = current !== null;

  // what was shown stays on screen while the menu shrinks away
  const shown = current ?? kept;
  useEffect(() => {
    if (current) setKept(current);
  }, [note, from, at, away]);

  // behind a lock or out of the foreground it goes at once, without shrinking away
  useEffect(() => {
    if (!away) return;
    progress.setValue(0);
    setKept(undefined);
    if (note) onClose();
  }, [away]);

  useEffect(() => {
    if (away) return;
    Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: calm ? 0 : visible ? SHOW_MS : HIDE_MS,
      easing: visible ? easeIn : easeOut,
      useNativeDriver: true,
    }).start(({ finished }) => finished && !visible && setKept(undefined));
  }, [visible, calm, progress, away]);

  if (!shown || away) return null;
  const item = shown.note;
  const rows: MenuRow<MenuAction | DocMenuAction>[] = isNote(item)
    ? noteMenuRows(item, viewOfNote(item), 'popover', refused.has(item.id))
    : docMenuRows(item, item.trashedAt ? 'trash' : 'notes', 'popover', docs.refused.has(item.id));
  const rowCount = rows.filter((r) => r.kind === 'row').length;
  const menuHeight = HEAD + rowCount * ROW + (rows.length - rowCount) * 9 + space.s2;
  const left = Math.min(Math.max(shown.at.x, MARGIN), width - WIDTH - MARGIN);
  const roomBelow = height - insets.bottom - shown.at.y - MARGIN;
  const top =
    menuHeight <= roomBelow
      ? shown.at.y
      : Math.max(insets.top + MARGIN, height - insets.bottom - menuHeight - MARGIN);
  const origin = [shown.at.x - left, shown.at.y - top] as const;

  const pick = (action: MenuAction | DocMenuAction, row: Origin) => {
    onClose();
    // a doc's rows only hold doc actions
    if (isNote(item)) act(action as MenuAction, item, shown.from, row);
    else actDoc(action as DocMenuAction, item, shown.from);
  };

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View
        style={[
          s.fill,
          { backgroundColor: s.theme.scheme === 'dark' ? '#0008' : '#0003', opacity: progress },
        ]}
      >
        <Pressable accessibilityLabel="Close" style={s.fill} onPress={onClose} />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[
          s.lift,
          {
            left: shown.from.x,
            top: shown.from.y,
            width: shown.from.w,
            transform: [
              { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) },
            ],
          },
        ]}
      >
        <View style={{ backgroundColor: s.theme.c.bg, borderRadius: radius.r3 }}>
          {isNote(item) ? (
            <NoteCard note={item} onLayoutHeight={NOOP} style={{ width: shown.from.w }} />
          ) : (
            <DocCard doc={item} onLayoutHeight={NOOP} style={{ width: shown.from.w }} />
          )}
        </View>
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        style={[
          s.menu,
          {
            left,
            top,
            opacity: progress,
            transformOrigin: [origin[0], origin[1], 0],
            transform: [
              { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
            ],
          },
        ]}
      >
        <View>
          <Txt
            size={12}
            tone="faint"
            numberOfLines={1}
            style={{
              paddingHorizontal: space.s4,
              paddingTop: space.s2,
              paddingBottom: space.s1,
              maxWidth: 260,
            }}
          >
            {isNote(item) ? menuHead(item) : item.title || 'Doc'}
          </Txt>
          <MenuRows
            rows={rows}
            height={ROW}
            rounded={MENU_ROUND.popover}
            fontSize={13.5}
            onPick={pick}
          />
        </View>
      </Animated.View>
    </Modal>
  );
}
