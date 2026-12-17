import type { ImageToken } from '@cache/core';
import { figureProps } from './figureProps';
import { ImagePic } from './ImagePic';
import type { ImageOps } from './types';

/** Header images: two side by side, an odd last one full width. */
export function ImageHeader({ images, ops }: { images: ImageToken[]; ops: ImageOps }) {
  if (!images.length) return null;
  return (
    <div className="img-head" contentEditable={false}>
      {images.map((t) => (
        <figure key={t.id} {...figureProps(t.id, ops)}>
          <ImagePic id={t.id} caption={t.caption} ops={ops} />
        </figure>
      ))}
    </div>
  );
}
