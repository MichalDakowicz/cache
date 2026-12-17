import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  View,
} from 'react-native';
import { useStore } from '../lib/store';
import { lockStore } from '../features/lock/lockStore';
import { useForeground } from '../native/appState';
import { useInsets } from './insets';
import { native } from '@cache/tokens/native';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';

interface Props {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  label: string;
}

const [x1, y1, x2, y2] = native.motion.ease;
const [ox1, oy1, ox2, oy2] = native.motion.easeOut;

const useStyles = makeStyles(({ c, ink }) => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...({ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const) },
  sheet: {
    paddingTop: space.s2,
    paddingHorizontal: space.s2,
    borderTopLeftRadius: radius.r3,
    borderTopRightRadius: radius.r3,
    backgroundColor: c.panel,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: c.lineHi,
  },
  grab: {
    width: 32,
    height: 4,
    marginTop: space.s1,
    marginBottom: space.s2,
    alignSelf: 'center',
    borderRadius: radius.pill,
    backgroundColor: ink(0.2),
  },
}));

/** A bottom sheet of Cache's own: grows from the bottom in 220 ms, leaves in 140 ms. */
export function Sheet({ visible, onClose, children, label }: Props) {
  const s = useStyles();
  const insets = useInsets();
  const progress = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  const [height, setHeight] = useState(400);
  // a Modal is its own Android window above the lock cover: nothing of it may outlive the lock
  const locked = useStore(lockStore).state.phase !== 'open';
  // the app switcher's thumbnail would show the sheet's Modal window, which sits above the cover
  const foreground = useForeground();

  useEffect(() => {
    if (!locked) return;
    setMounted(false);
    progress.setValue(0);
    if (visible) onClose();
  }, [locked, visible, onClose, progress]);

  useEffect(() => {
    // still asked for after the lock fell (a busy sheet ignores its close): show it again
    if (locked) return;
    // closing while the app is in the background (the gallery or camera took over): no Modal is
    // drawn, so a native-driven animation never ends and the sheet would come back dimmed
    if (!visible && !foreground) {
      progress.setValue(0);
      setMounted(false);
      return;
    }
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((calm) => {
      if (cancelled) return;
      if (visible) setMounted(true);
      Animated.timing(progress, {
        toValue: visible ? 1 : 0,
        duration: calm ? 0 : visible ? native.motion.in : native.motion.out,
        easing: visible ? Easing.bezier(x1, y1, x2, y2) : Easing.bezier(ox1, oy1, ox2, oy2),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && !visible) setMounted(false);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [visible, progress, locked, foreground]);

  if (locked || !foreground || !mounted) return null;
  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView behavior="padding" style={s.root}>
        <Animated.View
          style={[s.scrim, { backgroundColor: '#000', opacity: Animated.multiply(progress, 0.5) }]}
        >
          <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={label}
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          style={[
            s.sheet,
            { paddingBottom: Math.max(insets.bottom, space.s4) + space.s5 },
            {
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [height, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={s.grab} />
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
