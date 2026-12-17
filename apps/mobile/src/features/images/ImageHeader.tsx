import { View } from 'react-native';
import type { ImageToken } from '@cache/core';
import { space } from '../../theme/theme';
import { ImagePic } from './ImagePic';
import type { ImageOps } from './types';

const PAIR_RATIO = 1.33;
const WIDE_RATIO = 2.4;

/** Header images: two side by side, then one per row. A tap opens the viewer; the ⋯ is the viewer's. */
export function ImageHeader({ images, ops }: { images: ImageToken[]; ops: ImageOps }) {
  if (!images.length) return null;
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space.s2,
        marginTop: space.s1,
        marginBottom: space.s3,
      }}
    >
      {images.map((t, i) => (
        <View key={t.id} style={i < 2 ? { flexGrow: 1, flexBasis: '45%' } : { width: '100%' }}>
          <ImagePic
            id={t.id}
            caption={t.caption}
            ops={ops}
            more={false}
            ratio={i < 2 ? PAIR_RATIO : WIDE_RATIO}
          />
        </View>
      ))}
    </View>
  );
}
