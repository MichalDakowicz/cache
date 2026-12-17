import { Pressable, View } from 'react-native';
import type { ImageToken } from '@cache/core';
import { space } from '../../theme/theme';
import { Txt } from '../../ui/Txt';
import { ImagePic } from './ImagePic';
import type { ImageOps } from './types';

/** An image in the text: full width, its caption under it. */
export function ImageFigure({ token, ops }: { token: ImageToken; ops: ImageOps }) {
  return (
    <View style={{ marginVertical: space.s3 }}>
      <ImagePic id={token.id} caption={token.caption} ops={ops} />
      {token.caption ? (
        <Pressable
          style={{ marginTop: space.s2 }}
          onPress={() => ops.open(token.id, true)}
          accessibilityLabel={`Caption: ${token.caption}`}
        >
          <Txt size={12} tone="dim" lh={1.5}>
            {token.caption}
          </Txt>
        </Pressable>
      ) : null}
    </View>
  );
}
