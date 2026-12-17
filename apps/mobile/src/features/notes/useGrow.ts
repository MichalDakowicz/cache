import { useCallback, useRef } from 'react';
import { Animated, useWindowDimensions } from 'react-native';
import { easeIn, easeOut, HIDE_MS, SHOW_MS } from '../../ui/motion';
import type { Origin } from './noteNav';

/**
 * A full-screen surface that grows from the card it was opened from and shrinks back into it
 * (a note with no card to come from fades in a little smaller). `calm` skips the movement.
 */
export function useGrow(from: Origin | null, calm: boolean) {
  const progress = useRef(new Animated.Value(0)).current;
  const { width, height } = useWindowDimensions();
  const go = useCallback(
    (to: 0 | 1, done?: () => void) =>
      Animated.timing(progress, {
        toValue: to,
        duration: calm ? 0 : to ? SHOW_MS : HIDE_MS,
        easing: to ? easeIn : easeOut,
        useNativeDriver: true,
      }).start(({ finished }) => {
        // an animation cut short by the next one (a note opened again) has not arrived
        if (finished) done?.();
      }),
    [progress, calm],
  );
  const scale = from ? Math.max(from.w / width, 0.2) : 0.96;
  const dx = from ? from.x + from.w / 2 - width / 2 : 0;
  const dy = from ? from.y + from.h / 2 - height / 2 : 0;
  const style = {
    opacity: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }),
    transform: [
      { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [dx, 0] }) },
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) },
      { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [scale, 1] }) },
    ],
  };
  /** Back to nothing at once, for a surface replaced straight by another that grows in. */
  const restart = useCallback(() => progress.setValue(0), [progress]);
  return { go, restart, style };
}
