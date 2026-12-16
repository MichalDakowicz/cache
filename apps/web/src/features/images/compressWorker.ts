import { DISPLAY_MAX_EDGE, DISPLAY_QUALITY } from '@cache/core';
import { isAnimated } from './animated';
import type { Compressed } from './compress';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<File>) => void) | null;
  postMessage: (message: Compressed | null, transfer?: ArrayBuffer[]) => void;
};

const bytesOf = async (blob: Blob): Promise<Uint8Array> => new Uint8Array(await blob.arrayBuffer());

async function compress(file: File): Promise<Compressed> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const head = await bytesOf(file.slice(0, 64));
    if (isAnimated(file.type, head)) {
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
