import { useRef, useState, type ReactNode } from 'react';
import { Animated, View } from 'react-native';
import { easeIn, SHOW_MS, useCalm } from '../../ui/motion';
import { growsIn } from '../../lib/growIn';

const MEASURED = { position: 'absolute', top: 0, left: 0, right: 0 } as const;

/** Children that grow from no height to their own once, when `isNew` (instant under reduced motion). */
export function GrowIn({ isNew, children }: { isNew: boolean; children: ReactNode }) {
  const calm = useCalm();
  const [grows] = useState(isNew);
  const height = useRef(new Animated.Value(0)).current;
  const [done, setDone] = useState(false);
  const started = useRef(false);
  if (!grows) return <>{children}</>;
  return (
    <Animated.View style={done ? undefined : { height, overflow: 'hidden' }}>
      <View
        // measured out of the flow: an in-flow child of a 0-high clipping parent is laid out 0 high
        style={done ? undefined : MEASURED}
        onLayout={(e) => {
          const full = e.nativeEvent.layout.height;
          if (started.current || done || full <= 0) return;
          started.current = true;
          // the system's reduced-motion answer arrives after the first draw: it is read here
          if (!growsIn(true, calm)) return setDone(true);
          Animated.timing(height, {
            toValue: full,
            duration: SHOW_MS,
            easing: easeIn,
            useNativeDriver: false,
          }).start(() => setDone(true));
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}
