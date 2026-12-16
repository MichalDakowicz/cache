import type { ImageToken } from '@cache/core';
import { figureProps } from './figureProps';
import { ImagePic } from './ImagePic';
import type { ImageOps } from './types';

/** Attachments: a strip of small squares under the text. */
export function ImageAttach({ images, ops }: { images: ImageToken[]; ops: ImageOps }) {
  if (!images.length) return null;
  return (
    <div className="attach" contentEditable={false}>
      {images.map((t) => (
        <figure key={t.id} {...figureProps(t.id, ops)}>
          <ImagePic id={t.id} caption={t.caption} ops={ops} more={false} />
        </figure>
      ))}
    </div>
  );
}
