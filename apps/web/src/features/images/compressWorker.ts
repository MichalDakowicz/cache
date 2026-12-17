import { DISPLAY_MAX_EDGE, DISPLAY_QUALITY, keptFrames, sniffContainer } from '@cache/core';
import { imageSize } from '../vault/imageSize';
import type { Compressed, Size } from './compress';

interface Job {
  file: File;
}

/** Past this many pixels a picture is always decoded scaled down and never kept as it is. */
const PIXEL_BUDGET = 100_000_000;
const HEADER_BYTES = 512 * 1024;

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

async function compress({ file }: Job): Promise<Compressed> {
  const head = await bytesOf(file.slice(0, HEADER_BYTES));
  const size = imageSize(head);
  const huge = !!size && size.width * size.height > PIXEL_BUDGET;
  // the bytes decide what the file is, not its declared type
  const container = sniffContainer(head);
  if (!container) throw new Error('not a picture');
  // a picture too big to keep whole is flattened into a scaled still instead; so is a still
  // GIF/WebP and an animated AVIF, whose metadata is not cut out here
  const kept = huge ? null : await keptFrames(container, head, () => bytesOf(file));
  if (kept) return { ...kept, mime: `image/${container}` };
  const bitmap = await createImageBitmap(file, {
    imageOrientation: 'from-image',
    ...shrink(size),
  });
  try {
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
