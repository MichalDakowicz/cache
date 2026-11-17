import { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { useInsets } from './insets';
import { createStore, useStore } from '../lib/store';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { Txt } from './Txt';

const SHOW_MS = 4000;

const toasts = createStore<{ text: string | null; id: number }>({ text: null, id: 0 });

/** One toast at a time, in one fixed place above the dock. */
export function toast(text: string): void {
  toasts.set({ text, id: toasts.get().id + 1 });
}

const useStyles = makeStyles(({ c }) => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: {
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: space.s5,
    borderRadius: radius.pill,
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.lineHi,
    elevation: 8,
  },
}));

export function ToastHost() {
  const s = useStyles();
  const insets = useInsets();
  const { text, id } = useStore(toasts);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!text) return;
    Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 140, useNativeDriver: true }).start(() =>
        toasts.set({ text: null }),
      );
    }, SHOW_MS);
    return () => clearTimeout(timer);
  }, [id, text, opacity]);

  if (!text) return null;
  return (
    <View pointerEvents="none" style={[s.wrap, { bottom: insets.bottom + 92 }]}>
      <Animated.View style={[s.pill, { opacity }]}>
        <Txt size={13.5}>{text}</Txt>
      </Animated.View>
    </View>
  );
}
