import { useEffect, useRef } from 'react';
import type { ImageToken } from '@cache/core';
import { Caption } from './Caption';
import { figureProps } from './figureProps';
import { ImagePic } from './ImagePic';
import { growWhenShown } from './viewerFlip';
import type { ImageOps } from './types';

interface Props {
  token: ImageToken;
  ops: ImageOps;
  /** Just added: it opens a gap and grows into it. */
  grow?: boolean;
}

/** An image in the text: full width, its caption under it. */
export function ImageFigure({ token, ops, grow }: Props) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (grow && ref.current) return growWhenShown(ref.current);
  }, []);

  return (
    <figure ref={ref} contentEditable={false} {...figureProps(token.id, ops)}>
      <ImagePic id={token.id} caption={token.caption} ops={ops} />
      <Caption as="figcaption" text={token.caption} onSave={(t) => ops.caption(token.id, t)} />
    </figure>
  );
}
