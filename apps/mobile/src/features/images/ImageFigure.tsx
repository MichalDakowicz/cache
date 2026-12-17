import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { ImageToken } from '@cache/core';
import { takeGrow } from '../../lib/growIn';
import { space } from '../../theme/theme';
import { Txt } from '../../ui/Txt';
import { GrowIn } from './GrowIn';
import { ImagePic } from './ImagePic';
import type { ImageOps } from './types';

/** An image in the text: full width, its caption under it. A new one grows in. */
export function ImageFigure({ token, ops }: { token: ImageToken; ops: ImageOps }) {
  const [fresh] = useState(() => takeGrow(token.id));
  return (
    <GrowIn isNew={fresh !== null}>
      <View style={{ marginVertical: space.s3 }}>
        <ImagePic id={token.id} caption={token.caption} ops={ops} ratio={fresh?.ratio} />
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
    </GrowIn>
  );
}
