import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, View, useWindowDimensions } from 'react-native';
import { menuHead, viewOfNote, type Note } from '@cache/core';
import { noteMenuRows, type MenuAction } from '../../lib/noteMenu';
import { useStore } from '../../lib/store';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { MENU_ROUND, MenuRows } from '../../ui/MenuRows';
import { easeIn, easeOut, HIDE_MS, SHOW_MS, useCalm } from '../../ui/motion';
import { Txt } from '../../ui/Txt';
import { useInsets } from '../../ui/insets';
import { useForeground } from '../../native/appState';
import { lockStore } from '../lock/lockStore';
import { act } from './menuAct';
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
  note: Note | null;
  from: Origin | null;
  at: { x: number; y: number } | null;
  onClose: () => void;
}) {
  const s = useStyles();
  const { refused } = useNotes();
  const { width, height } = useWindowDimensions();
  const insets = useInsets();
  const calm = useCalm();
  const progress = useRef(new Animated.Value(0)).current;
  const locked = useStore(lockStore).state.phase !== 'open';
  // the app switcher's thumbnail would show this Modal window: nothing of it stays in the background
  const foreground = useForeground();
  const [kept, setKept] = useState<{ note: Note; from: Origin; at: { x: number; y: number } }>();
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
  const rows = noteMenuRows(
    shown.note,
    viewOfNote(shown.note),
    'popover',
    refused.has(shown.note.id),
  );
  const rowCount = rows.filter((r) => r.kind === 'row').length;
  const menuHeight = HEAD + rowCount * ROW + (rows.length - rowCount) * 9 + space.s2;
  const left = Math.min(Math.max(shown.at.x, MARGIN), width - WIDTH - MARGIN);
  const roomBelow = height - insets.bottom - shown.at.y - MARGIN;
  const top =
    menuHeight <= roomBelow
      ? shown.at.y
      : Math.max(insets.top + MARGIN, height - insets.bottom - menuHeight - MARGIN);
  const origin = [shown.at.x - left, shown.at.y - top] as const;

  const pick = (action: MenuAction, row: Origin) => {
    onClose();
    act(action, shown.note, shown.from, row);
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
          <NoteCard note={shown.note} onLayoutHeight={NOOP} style={{ width: shown.from.w }} />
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
            {menuHead(shown.note)}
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
