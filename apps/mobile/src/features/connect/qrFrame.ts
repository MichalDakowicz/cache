import jsQR from 'jsqr';
import { decode } from 'jpeg-js';
import { fromBase64 } from '@cache/crypto';

/** The camera's frames are small; anything bigger than this is not one of them. */
const MAX_MP = 4;
const MAX_MB = 64;

/**
 * The text of the QR code in a JPEG frame (base64), or null. Decoded on the phone in JS: no Google
 * ML Kit, nothing leaves the device. A frame that is not a readable JPEG is simply "no code".
 */
export function qrFromJpeg(base64: string): string | null {
  try {
    const image = decode(fromBase64(base64), {
      useTArray: true,
      formatAsRGBA: true,
      maxResolutionInMP: MAX_MP,
      maxMemoryUsageInMB: MAX_MB,
    });
    const pixels = new Uint8ClampedArray(
      image.data.buffer,
      image.data.byteOffset,
      image.data.length,
    );
    return (
      jsQR(pixels, image.width, image.height, { inversionAttempts: 'dontInvert' })?.data ?? null
    );
  } catch {
    return null;
  }
}
