import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Modal, Pressable, View } from 'react-native';
import { useStore } from '../lib/store';
import { lockStore } from '../features/lock/lockStore';
import { useForeground } from '../native/appState';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { easeIn, easeOut, HIDE_MS, SHOW_MS, useCalm } from './motion';

const useStyles = makeStyles(({ c }) => ({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  card: {
    marginTop: 96,
    marginHorizontal: space.s4,
    paddingTop: space.s5,
    paddingHorizontal: space.s4,
    paddingBottom: space.s4,
    borderRadius: radius.r3,
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.lineHi,
    elevation: 12,
  },
}));

/** A card raised over a scrim, 96 px from the top (boards 33 and 37); Back closes it. */
export function CardDialog({
  visible,
  onClose,
  label,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const s = useStyles();
  const calm = useCalm();
  const progress = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  // a Modal is its own window above the lock cover: nothing of it may outlive the lock
  const locked = useStore(lockStore).state.phase !== 'open';
  const foreground = useForeground();
  const away = locked || !foreground;

  useEffect(() => {
    if (!away) return;
    progress.setValue(0);
    setMounted(false);
    if (visible) onClose();
  }, [away, visible, onClose, progress]);

  useEffect(() => {
    if (away) return;
    if (visible) setMounted(true);
    Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: calm ? 0 : visible ? SHOW_MS : HIDE_MS,
      easing: visible ? easeIn : easeOut,
      useNativeDriver: true,
    }).start(({ finished }) => finished && !visible && setMounted(false));
  }, [visible, calm, progress, away]);

  if (away || !mounted) return null;
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View
        style={[s.fill, { backgroundColor: '#000', opacity: Animated.multiply(progress, 0.5) }]}
      >
        <Pressable accessibilityLabel="Close" style={s.fill} onPress={onClose} />
      </Animated.View>
      <View pointerEvents="box-none" style={s.fill}>
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={label}
          style={[
            s.card,
            {
              opacity: progress,
              transform: [
                { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
              ],
            },
          ]}
        >
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}
