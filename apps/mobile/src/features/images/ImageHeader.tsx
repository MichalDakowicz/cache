import { View } from 'react-native';
import type { ImageToken } from '@cache/core';
import { space } from '../../theme/theme';
import { ImagePic } from './ImagePic';
import type { ImageOps } from './types';

const PAIR_RATIO = 1.33;
const WIDE_RATIO = 2.4;

/**
 * Header images: the first two side by side in one row (cropped to fit, whatever their shape),
 * then one per row. A tap opens the viewer; the ⋯ is the viewer's.
 */
export function ImageHeader({ images, ops }: { images: ImageToken[]; ops: ImageOps }) {
  if (!images.length) return null;
  const pic = (t: ImageToken, ratio: number) => (
    <ImagePic id={t.id} caption={t.caption} ops={ops} more={false} ratio={ratio} />
  );
  return (
    <View style={{ gap: space.s2, marginTop: space.s1, marginBottom: space.s3 }}>
      <View style={{ flexDirection: 'row', gap: space.s2 }}>
        {images.slice(0, 2).map((t) => (
          <View key={t.id} style={{ flex: 1 }}>
            {pic(t, PAIR_RATIO)}
          </View>
        ))}
      </View>
      {images.slice(2).map((t) => (
        <View key={t.id}>{pic(t, WIDE_RATIO)}</View>
      ))}
    </View>
  );
}
