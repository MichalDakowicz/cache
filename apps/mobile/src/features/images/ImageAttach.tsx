import { View } from 'react-native';
import type { ImageToken } from '@cache/core';
import { space } from '../../theme/theme';
import { ImagePic } from './ImagePic';
import type { ImageOps } from './types';

/** Attachments: a strip of 64 px squares above the tags. */
export function ImageAttach({ images, ops }: { images: ImageToken[]; ops: ImageOps }) {
  if (!images.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s2, marginTop: space.s4 }}>
      {images.map((t) => (
        <View key={t.id} style={{ width: 64 }}>
          <ImagePic id={t.id} caption={t.caption} ops={ops} more={false} ratio={1} />
        </View>
      ))}
    </View>
  );
}
