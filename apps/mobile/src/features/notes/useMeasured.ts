import { useRef } from 'react';
import type { GestureResponderEvent, HostInstance } from 'react-native';
import type { Origin } from './noteNav';

/**
 * A card's ref and a press handler maker: it hands over where the card is in the window and where
 * the finger is, which is what an open item grows from and a long-press menu opens at.
 */
export function useMeasured() {
  const ref = useRef<HostInstance>(null);
  const measured =
    (then: (from: Origin, at: { x: number; y: number }) => void) => (e: GestureResponderEvent) => {
      const at = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      ref.current?.measureInWindow((x, y, w, h) => then({ x, y, w, h }, at));
    };
  return { ref, measured };
}
