import { useRef } from 'react';
import { Animated, View } from 'react-native';
import { flatten } from '../lib/color';
import { useTheme } from '../theme/theme';
import { Fade } from './Fade';
import { useInsets } from './insets';

/** Pass `onScroll` to an `Animated.ScrollView` and draw `<ScrollEdges y={y} />` over it. */
export function useScrollY(onOffset?: (offset: number) => void) {
  const y = useRef(new Animated.Value(0)).current;
  const heard = useRef(onOffset);
  heard.current = onOffset;
  const onScroll = useRef(
    Animated.event([{ nativeEvent: { contentOffset: { y } } }], {
      useNativeDriver: true,
      listener: (e: unknown) =>
        heard.current?.(
          (e as { nativeEvent: { contentOffset: { y: number } } }).nativeEvent.contentOffset.y,
        ),
    }),
  ).current;
  return { y, onScroll };
}

const TOP_FADE = 24;
/** The dock (44 + padding) and its gap above the bottom inset, plus a little room to fade. */
const BOTTOM_ZONE = 110;

/**
 * Content scrolls under the status bar and the dock and fades out there. The status bar edge shows
 * only once the content has moved; at rest the first row sits clear of it.
 */
export function ScrollEdges({ y }: { y: Animated.Value }) {
  const { c } = useTheme();
  const insets = useInsets();
  const color = flatten(c.bg, c.bg)?.join(',') ?? '0,0,0';
  const topOpacity = y.interpolate({
    inputRange: [0, TOP_FADE],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, opacity: topOpacity }}
      >
        <View style={{ height: insets.top, backgroundColor: c.bg }} />
        <Fade height={TOP_FADE} color={color} direction="up" />
      </Animated.View>
      <View pointerEvents="none" style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}>
        <Fade height={insets.bottom + BOTTOM_ZONE} color={color} direction="down" solidAt={0.6} />
      </View>
    </>
  );
}
