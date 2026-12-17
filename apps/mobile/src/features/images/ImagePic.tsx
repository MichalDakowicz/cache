import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { hidesPic, ImageState } from './ImageState';
import type { ImagePicProps } from './types';
import { useImageState } from './useImageState';
import { useImageUri } from './useImageUri';

const DEFAULT_RATIO = 1.6;
const FILL = { width: '100%', height: '100%' } as const;

const useStyles = makeStyles(({ c }) => ({
  pic: { borderRadius: radius.r2, overflow: 'hidden', backgroundColor: c.panel },
  fill: { width: '100%', height: '100%' },
  more: {
    position: 'absolute',
    top: space.s1,
    right: space.s1,
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glassFill,
  },
}));

/** Shapes seen this run: one drawn again (a long doc scrolled back) takes its height at once. */
const shapes = new Map<string, number>();

/** The picture itself with its upload or download state. */
export function ImagePic({ id, caption, ops, more = true, ratio }: ImagePicProps) {
  const s = useStyles();
  const { pipeline, status, offline, waiting } = useImageState(id);
  const uri = useImageUri(id, status);
  const [natural, setNatural] = useState(() => shapes.get(id) ?? null);
  const state = {
    status,
    offline,
    waiting,
    here: uri !== null,
    onRetry: () => pipeline?.retryImage(id),
  };
  const panel = hidesPic(state);

  return (
    <View style={[s.pic, { aspectRatio: ratio ?? natural ?? DEFAULT_RATIO }]}>
      {uri && !panel && (
        <Pressable
          style={s.fill}
          onPress={() => ops.open(id)}
          accessibilityRole="imagebutton"
          accessibilityLabel={caption || 'Image'}
        >
          <Image
            source={{ uri }}
            style={FILL}
            resizeMode="cover"
            onLoad={(e) => {
              const { width, height } = e.nativeEvent.source;
              if (ratio !== undefined || !(width > 0 && height > 0)) return;
              shapes.set(id, width / height);
              setNatural(width / height);
            }}
          />
        </Pressable>
      )}
      <ImageState {...state} />
      {more && !panel && (
        <Pressable
          style={s.more}
          hitSlop={6}
          onPress={() => ops.menu(id)}
          accessibilityRole="button"
          accessibilityLabel="More"
        >
          <Icon name="more" />
        </Pressable>
      )}
    </View>
  );
}
