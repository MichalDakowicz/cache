import { Animated, Image } from 'react-native';
import { displayUri } from '../../native/imageBlobs';

interface Props {
  id: string;
  box: { w: number; h: number };
  /** -1 the page before, 0 the one shown, 1 the page after. */
  offset: -1 | 0 | 1;
  gesture: { scale: Animated.Value; x: Animated.Value; y: Animated.Value };
}

/** One picture of the viewer, the size of the area; only the shown one zooms and moves. */
export function ViewerSlide({ id, box, offset, gesture }: Props) {
  const zoomed =
    offset === 0
      ? [{ translateX: gesture.x }, { translateY: gesture.y }, { scale: gesture.scale }]
      : [];
  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: 0,
        left: offset * box.w,
        width: box.w,
        height: box.h,
        transform: zoomed,
      }}
    >
      <Image
        source={{ uri: displayUri(id) }}
        style={{ width: box.w, height: box.h }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </Animated.View>
  );
}
