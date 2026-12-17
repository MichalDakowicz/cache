import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  TextInput,
  View,
  type TextInputInstance,
  type LayoutChangeEvent,
} from 'react-native';
import type { FoundImage } from '@cache/core';
import { font } from '../../theme/fonts';
import { caretProps } from '../../theme/caretProps';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { useInsets } from '../../ui/insets';
import { easeIn, easeOut, HIDE_MS, SHOW_MS, useCalm } from '../../ui/motion';
import { ToastHost } from '../../ui/Toast';
import { Txt } from '../../ui/Txt';
import { useForeground } from '../../native/appState';
import { useIsOpen } from '../lock/lockStore';
import { ViewerSlide } from './ViewerSlide';
import { useViewerGesture } from './useViewerGesture';

/** The ⋯ sheet's window must be gone first: Android opens no keyboard for a window behind another. */
const CAPTION_FOCUS_MS = HIDE_MS + 160;

export interface ViewerShown {
  list: FoundImage[];
  at: number;
  /** Bumped by every ask to caption, so asking again while it is open puts the caret back. */
  captionTurn: number;
  /** The caption line is the input: set by Caption…, cleared by leaving the caption. */
  captioning: boolean;
}

interface Props {
  shown: ViewerShown | null;
  onStep: (by: -1 | 1) => void;
  onMenu: (id: string) => void;
  onCaption: (id: string, text: string) => void;
  onClose: () => void;
}

const useStyles = makeStyles(({ c }) => ({
  root: { flex: 1, backgroundColor: c.bg },
  // over the picture, as on the board: the picture is centred on the whole screen
  bar: {
    ...({ position: 'absolute', left: 0, right: 0, top: 0, zIndex: 1 } as const),
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: space.s2,
  },
  btn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  area: { flex: 1, overflow: 'hidden' },
  track: { ...({ position: 'absolute', left: 0, top: 0, bottom: 0 } as const) },
  caption: {
    ...({ position: 'absolute', left: 0, right: 0, bottom: 0 } as const),
    minHeight: 48,
    paddingHorizontal: space.s4,
    paddingVertical: space.s3,
  },
  input: { padding: 0, margin: 0, fontSize: 13, textAlign: 'center' },
}));

/** Board 43: the picture alone, full screen; ⋯ and Close on top, its caption below. */
export function ImageViewer({ shown, onStep, onMenu, onCaption, onClose }: Props) {
  const s = useStyles();
  const { c } = s.theme;
  const insets = useInsets();
  const calm = useCalm();
  const open = useIsOpen();
  const foreground = useForeground();
  // the last picture shown stays while the viewer fades out, whatever happens to the note
  const [held, setHeld] = useState(shown);
  if (shown && shown !== held) setHeld(shown);
  const fade = useRef(new Animated.Value(0)).current;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [draft, setDraft] = useState('');
  const input = useRef<TextInputInstance>(null);

  const list = held?.list ?? [];
  const at = held?.at ?? 0;
  const current = list[at];
  const room = { before: at > 0, after: at < list.length - 1 };
  const gesture = useViewerGesture({ box, room, onPage: onStep, calm });

  // the next picture starts at 1×, centred, with its own caption
  useLayoutEffect(() => {
    gesture.reset();
  }, [current?.id]);

  useEffect(() => {
    Animated.timing(fade, {
      toValue: shown ? 1 : 0,
      duration: calm ? 0 : shown ? SHOW_MS : HIDE_MS,
      easing: shown ? easeIn : easeOut,
      useNativeDriver: true,
    }).start(({ finished }) => finished && !shown && setHeld(null));
  }, [!!shown, calm]);

  useEffect(() => {
    if (!current) return;
    setDraft(current.caption);
    if (!held?.captioning) return;
    const timer = setTimeout(() => input.current?.focus(), CAPTION_FOCUS_MS);
    return () => clearTimeout(timer);
  }, [current?.id, held?.captionTurn]);

  // a Modal is its own window above the lock cover: it may not outlive the lock
  useEffect(() => {
    if (shown && !open) onClose();
  }, [open, !!shown]);

  const commit = () => {
    if (current && held?.captioning && draft.trim() !== current.caption) {
      onCaption(current.id, draft.trim());
    }
  };
  const leave = () => {
    commit();
    onClose();
  };

  if (!held || !current || !open || !foreground) return null;
  const onArea = (e: LayoutChangeEvent) =>
    setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const slide = (item: FoundImage | undefined, offset: -1 | 0 | 1) =>
    item && box.w > 0 ? (
      <ViewerSlide key={item.id} id={item.id} box={box} offset={offset} gesture={gesture.values} />
    ) : null;

  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={leave}
    >
      <Animated.View style={[s.root, { opacity: fade }]}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          {/* absolute children ignore padding: in here the caption rises with the keyboard */}
          <View style={{ flex: 1 }}>
            <View pointerEvents="box-none" style={[s.bar, { top: insets.top }]}>
              <Pressable
                style={s.btn}
                accessibilityRole="button"
                accessibilityLabel="More"
                onPress={() => onMenu(current.id)}
              >
                <Icon name="more" size={20} color={c.text} />
              </Pressable>
              <Pressable
                style={s.btn}
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={leave}
              >
                <Icon name="close" size={20} color={c.text} />
              </Pressable>
            </View>
            <View style={s.area} onLayout={onArea} {...gesture.handlers}>
              <Animated.View
                style={[
                  s.track,
                  { width: box.w, transform: [{ translateX: gesture.values.page }] },
                ]}
              >
                {slide(list[at - 1], -1)}
                {slide(current, 0)}
                {slide(list[at + 1], 1)}
              </Animated.View>
            </View>
            {/* only the input takes touches: a swipe over the strip or its text still pages */}
            <View
              pointerEvents={held.captioning ? 'box-none' : 'none'}
              style={[s.caption, { paddingBottom: Math.max(insets.bottom, space.s4) }]}
            >
              {held.captioning ? (
                <TextInput
                  ref={input}
                  value={draft}
                  onChangeText={setDraft}
                  onEndEditing={commit}
                  placeholder="Add a caption"
                  placeholderTextColor={c.faint}
                  {...caretProps(c)}
                  accessibilityLabel="Caption"
                  returnKeyType="done"
                  submitBehavior="blurAndSubmit"
                  style={[s.input, { fontFamily: font(400), color: c.dim }]}
                />
              ) : current.caption ? (
                <Txt size={13} tone="dim" lh={1.5} style={{ textAlign: 'center' }}>
                  {current.caption}
                </Txt>
              ) : null}
            </View>
          </View>
        </KeyboardAvoidingView>
        {/* the viewer is its own window over the app's: a toast it causes (Save original) shows here */}
        <ToastHost />
      </Animated.View>
    </Modal>
  );
}
