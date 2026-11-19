import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { tagsInUse, type Note } from '@cache/core';
import { addTagToBody, cleanTag, hasTag } from '../../lib/addTag';
import { useStore } from '../../lib/store';
import { useForeground } from '../../native/appState';
import { font } from '../../theme/fonts';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { useInsets } from '../../ui/insets';
import { easeIn, easeOut, HIDE_MS, SHOW_MS, useCalm } from '../../ui/motion';
import { Txt } from '../../ui/Txt';
import { noteTouch } from '../lock/activity';
import { isOpen, lockStore } from '../lock/lockStore';
import * as actions from './noteActions';
import { bridgeFor, menus, type Origin } from './noteNav';
import { useNotes } from './useNotes';
import { caretProps } from '../../theme/caretProps';

const WIDTH = 264;
const MARGIN = space.s2;
const MAX_SUGGESTIONS = 8;

const useStyles = makeStyles(({ c }) => ({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  panel: {
    position: 'absolute',
    width: WIDTH,
    padding: space.s2,
    gap: space.s2,
    borderRadius: radius.r2,
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.lineHi,
    elevation: 12,
  },
  field: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: space.s3,
    borderRadius: radius.r1,
    borderWidth: 1,
    borderColor: c.line,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 },
  chip: {
    height: 32,
    paddingHorizontal: space.s3,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.line,
  },
}));

interface Shown {
  note: Note;
  from: Origin | null;
}

/**
 * "Add tag…": a small popover that grows from the menu row that opened it. One field with the
 * `#` as part of it, and the tags already in use below as suggestions; Done adds the typed one.
 * It stays above the keyboard.
 */
export function TagPopover() {
  const s = useStyles();
  const { c } = s.theme;
  const { tag } = useStore(menus);
  const { all } = useNotes();
  const { width } = useWindowDimensions();
  const insets = useInsets();
  const calm = useCalm();
  const foreground = useForeground();
  const open = useStore(lockStore).state.phase === 'open';
  const progress = useRef(new Animated.Value(0)).current;
  const [text, setText] = useState('');
  const [room, setRoom] = useState(0);
  const [tall, setTall] = useState(120);
  const [kept, setKept] = useState<Shown>();

  const note = all.find((n) => n.id === tag?.id) ?? null;
  const current: Shown | null = tag && note && open && foreground ? { note, from: tag.from } : null;
  const visible = current !== null;
  const shown = current ?? kept;
  const typed = cleanTag(text);

  const close = () => {
    menus.set({ tag: null });
    setText('');
  };

  // behind a lock or in the background nothing of it stays, not even while it shrinks away
  useEffect(() => {
    if (open && foreground) return;
    progress.setValue(0);
    setKept(undefined);
    if (tag) close();
  }, [open, foreground, tag, progress]);

  useEffect(() => {
    if (current) setKept(current);
  }, [note, tag]);

  useEffect(() => {
    if (!open || !foreground) return;
    Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: calm ? 0 : visible ? SHOW_MS : HIDE_MS,
      easing: visible ? easeIn : easeOut,
      useNativeDriver: true,
    }).start(({ finished }) => finished && !visible && setKept(undefined));
  }, [visible, calm, progress, open, foreground]);

  const suggestions = useMemo(
    () =>
      tagsInUse(all)
        .filter((t) => !shown?.note.tags.includes(t) && t.startsWith(typed))
        .slice(0, MAX_SUGGESTIONS),
    [all, shown, typed],
  );

  if (!shown || !open || !foreground) return null;

  const add = (name: string) => {
    const { note: target } = shown;
    if (cleanTag(name) && !hasTag(target.tags, name)) {
      const live = bridgeFor(target.id);
      if (live) live.apply(addTagToBody(live.read(), name));
      else actions.addTag(target, name);
    }
    close();
  };

  const from = shown.from;
  const left = from
    ? Math.min(Math.max(from.x, MARGIN), width - WIDTH - MARGIN)
    : (width - WIDTH) / 2;
  // `room` is the height the keyboard leaves: the popover is kept inside it
  const floor = (room || 0) - tall - MARGIN;
  const top = Math.max(insets.top + MARGIN, from ? Math.min(from.y, floor) : floor / 2);
  const origin = [
    (from ? from.x + from.w / 2 : left + WIDTH / 2) - left,
    from ? from.y + from.h / 2 - top : tall / 2,
  ] as const;

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView
        behavior="padding"
        style={s.fill}
        onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
      >
        <Animated.View
          style={[
            s.fill,
            { backgroundColor: s.theme.scheme === 'dark' ? '#0006' : '#0002', opacity: progress },
          ]}
        >
          <Pressable accessibilityLabel="Close" style={s.fill} onPress={close} />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel="Add tag"
          onLayout={(e) => setTall(e.nativeEvent.layout.height)}
          style={[
            s.panel,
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
          <View style={s.field}>
            <Txt size={14} tone="dim">
              #
            </Txt>
            <TextInput
              autoFocus
              value={text}
              onChangeText={(next) => {
                if (!isOpen()) return;
                noteTouch();
                setText(next);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => add(typed)}
              {...caretProps(c)}
              accessibilityLabel="Add tag"
              style={{ flex: 1, padding: 0, fontSize: 14, fontFamily: font(400), color: c.text }}
            />
          </View>
          {suggestions.length > 0 ? (
            <View style={s.chips}>
              {suggestions.map((name) => (
                <Pressable
                  key={name}
                  accessibilityRole="button"
                  style={s.chip}
                  onPress={() => add(name)}
                >
                  <Txt size={13} tone="dim">
                    #{name}
                  </Txt>
                </Pressable>
              ))}
            </View>
          ) : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
