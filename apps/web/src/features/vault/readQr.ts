import { imageSize } from './imageSize';

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
const FIRST_SIDE = 2000;
const RETRY_SIDE = 4000;

export function fitSize(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Starts loading the decoder, so the first image has no wait. A failure here is not worth showing. */
export function preloadQr(): void {
  void import('jsqr').catch(() => undefined);
}

type Size = { width: number; height: number };

async function decode(image: Blob, header: Size | null, side: number) {
  const fit = header && fitSize(header.width, header.height, side);
  // asking for the small size up front keeps the full-size bitmap from ever existing
  const bitmap = await createImageBitmap(
    image,
    fit && header && fit.width < header.width
      ? { resizeWidth: fit.width, resizeHeight: fit.height, resizeQuality: 'high' }
      : {},
  );
  try {
    const original = header ?? { width: bitmap.width, height: bitmap.height };
    // a GIF can declare a tiny header and hold a huge frame
    if (Math.max(original.width * original.height, bitmap.width * bitmap.height) > MAX_PIXELS)
      return { text: null, scaled: false };
    const { width, height } = fitSize(bitmap.width, bitmap.height, side);
    const canvas =
      typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement('canvas'), { width, height });
    const context = canvas.getContext('2d', { willReadFrequently: true }) as
      CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!context) return { text: null, scaled: false };
    context.drawImage(bitmap, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height);
    const { default: jsQR } = await import('jsqr');
    return {
      text: jsQR(pixels.data, width, height)?.data ?? null,
      scaled: Math.max(original.width, original.height) > side,
    };
  } finally {
    bitmap.close();
  }
}

/**
 * The text of the QR code in an image, or null. Decoded in memory only: the image is never
 * stored or sent, and the bitmap is closed as soon as its pixels are read. A big image is read
 * at a smaller size first, and once more at a larger one when that finds nothing.
 */
export async function readQr(image: Blob): Promise<string | null> {
  if (image.size > MAX_BYTES || !image.type.startsWith('image/')) return null;
  try {
    const head = new Uint8Array(await image.slice(0, 262144).arrayBuffer());
    const header = imageSize(head);
    if (header && header.width * header.height > MAX_PIXELS) return null;
    const first = await decode(image, header, FIRST_SIDE);
    if (first.text !== null || !first.scaled) return first.text;
    return (await decode(image, header, RETRY_SIDE)).text;
  } catch {
    return null;
  }
}
