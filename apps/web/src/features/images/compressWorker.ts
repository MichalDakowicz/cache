import { DISPLAY_MAX_EDGE, DISPLAY_QUALITY } from '@cache/core';
import { isAnimated } from './animated';
import type { Compressed, Size } from './compress';

interface Job {
  file: File;
  size: Size | null;
}

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Job>) => void) | null;
  postMessage: (message: Compressed | null, transfer?: ArrayBuffer[]) => void;
};

const bytesOf = async (blob: Blob): Promise<Uint8Array> => new Uint8Array(await blob.arrayBuffer());

/** Scales while decoding; only the long edge is given, so the shape is kept either way. */
const shrink = (size: Size | null): ImageBitmapOptions => {
  if (!size || Math.max(size.width, size.height) <= DISPLAY_MAX_EDGE) return {};
  const edge = size.width >= size.height ? 'resizeWidth' : 'resizeHeight';
  return { [edge]: DISPLAY_MAX_EDGE, resizeQuality: 'high' };
};

async function compress({ file, size }: Job): Promise<Compressed> {
  const animated = isAnimated(file.type, await bytesOf(file.slice(0, 64)));
  if (animated && size) return { bytes: await bytesOf(file), mime: file.type, ...size };
  const bitmap = await createImageBitmap(file, {
    imageOrientation: 'from-image',
    ...shrink(size),
  });
  try {
    if (animated) {
      const bytes = await bytesOf(file);
      return { bytes, mime: file.type, width: bitmap.width, height: bitmap.height };
    }
    const scale = Math.min(1, DISPLAY_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no canvas');
    context.drawImage(bitmap, 0, 0, width, height);
    const out = await canvas.convertToBlob({ type: 'image/webp', quality: DISPLAY_QUALITY });
    return { bytes: await bytesOf(out), mime: out.type, width, height };
  } finally {
    bitmap.close();
  }
}

/** One picture per worker, so the page and typing never wait on it. */
scope.onmessage = (e) => {
  void compress(e.data).then(
    (made) => scope.postMessage(made, [made.bytes.buffer as ArrayBuffer]),
    () => scope.postMessage(null),
  );
};
