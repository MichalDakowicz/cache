import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Modal, Pressable, useWindowDimensions } from 'react-native';
import { useStore } from '../lib/store';
import { lockStore } from '../features/lock/lockStore';
import { useForeground } from '../native/appState';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { easeIn, easeOut, HIDE_MS, SHOW_MS, useCalm } from './motion';
import { useInsets } from './insets';

const WIDTH = 232;
const MARGIN = space.s2;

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
}));

/** A small menu that grows from the finger, like right-click; the area around it closes it. */
export function Popover({
  at,
  onClose,
  label,
  children,
}: {
  /** Where the finger is; null while closed. */
  at: { x: number; y: number } | null;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const s = useStyles();
  const calm = useCalm();
  const insets = useInsets();
  const { width, height } = useWindowDimensions();
  const progress = useRef(new Animated.Value(0)).current;
  const [size, setSize] = useState(0);
  const [kept, setKept] = useState<{ x: number; y: number } | null>(null);
  const locked = useStore(lockStore).state.phase !== 'open';
  const foreground = useForeground();
  const away = locked || !foreground;
  const point = away ? null : (at ?? kept);

  useEffect(() => {
    if (at) setKept(at);
  }, [at]);

  useEffect(() => {
    if (!away) return;
    progress.setValue(0);
    setKept(null);
    if (at) onClose();
  }, [away, at, onClose, progress]);

  useEffect(() => {
    if (away) return;
    Animated.timing(progress, {
      toValue: at ? 1 : 0,
      duration: calm ? 0 : at ? SHOW_MS : HIDE_MS,
      easing: at ? easeIn : easeOut,
      useNativeDriver: true,
    }).start(({ finished }) => finished && !at && setKept(null));
  }, [at, calm, progress, away]);

  if (!point) return null;
  const left = Math.min(Math.max(point.x, MARGIN), width - WIDTH - MARGIN);
  // it opens downward from the finger, or upward when the screen's bottom is too near
  const up = size > 0 && point.y + size > height - insets.bottom - MARGIN;
  const top = up ? Math.max(point.y - size, insets.top + MARGIN) : point.y;
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={s.fill} onPress={onClose} />
      <Animated.View
        accessibilityViewIsModal
        accessibilityLabel={label}
        onLayout={(e) => setSize(e.nativeEvent.layout.height)}
        style={[
          s.menu,
          {
            left,
            top,
            opacity: size > 0 ? progress : 0,
            transformOrigin: [point.x - left, up ? size : 0, 0],
            transform: [
              { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
            ],
          },
        ]}
      >
        {children}
      </Animated.View>
    </Modal>
  );
}
