import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { DOT_HIT_SLOP, DOT_HIT_WIDTH } from '../lib/dotHit';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { easeIn, easeOut, HIDE_MS, SHOW_MS, useCalm } from './motion';
import { Txt } from './Txt';

export interface DockDotProps {
  /** `faint` is offline, `warn` is something that needs a look. */
  tone: 'faint' | 'warn';
  caption: string;
  /** The caption is showing. */
  shown: boolean;
  onPress: () => void;
}

const SIZE = 8;

const useStyles = makeStyles(({ c }) => ({
  // the tap area is the pill's end padding, reaching out past the edge (hitSlop) to 48 dp: the label
  // is never covered and the pill's own size never changes
  hit: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: DOT_HIT_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: SIZE, height: SIZE, borderRadius: radius.pill },
  cap: {
    paddingVertical: 6,
    paddingHorizontal: space.s3,
    borderRadius: radius.pill,
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.lineHi,
    elevation: 8,
  },
}));

/** Board 17: the dot at the dock's right end. It overlays the Settings item; nothing moves. */
export function DockDot({ tone, caption, onPress }: DockDotProps) {
  const s = useStyles();
  const { c } = s.theme;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={caption}
      style={s.hit}
      hitSlop={DOT_HIT_SLOP}
      onPress={onPress}
    >
      <View style={[s.dot, { backgroundColor: tone === 'warn' ? c.warn : c.faint }]} />
    </Pressable>
  );
}

/** What the dot says, in a small pill just above the dock, right-aligned like the board. */
export function DockDotCaption({ caption, shown }: Pick<DockDotProps, 'caption' | 'shown'>) {
  const s = useStyles();
  const calm = useCalm();
  const opacity = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(shown);
  const [text, setText] = useState(caption);
  if (shown && text !== caption) setText(caption);

  useEffect(() => {
    if (shown) setMounted(true);
    Animated.timing(opacity, {
      toValue: shown ? 1 : 0,
      duration: calm ? 0 : shown ? SHOW_MS : HIDE_MS,
      easing: shown ? easeIn : easeOut,
      useNativeDriver: true,
    }).start(({ finished }) => finished && !shown && setMounted(false));
  }, [shown, calm, opacity]);

  if (!mounted) return null;
  return (
    <Animated.View pointerEvents="none" style={[s.cap, { opacity }]}>
      <Txt size={12} tone="soft">
        {text}
      </Txt>
    </Animated.View>
  );
}
