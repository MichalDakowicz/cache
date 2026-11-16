import qrcode from 'qrcode-generator';
import { encode } from 'jpeg-js';
import { toBase64 } from '@cache/crypto';
import { describe, expect, it } from 'vitest';
import { qrFromJpeg } from './qrFrame';

/** A JPEG of a QR code with a quiet zone, like a camera frame of the screen. */
function frameOf(text: string, scale = 6): string {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const modules = code.getModuleCount();
  const side = (modules + 8) * scale;
  const data = new Uint8Array(side * side * 4).fill(255);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const r = Math.floor(y / scale) - 4;
      const c = Math.floor(x / scale) - 4;
      if (r >= 0 && c >= 0 && r < modules && c < modules && code.isDark(r, c)) {
        const i = (y * side + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 0;
      }
    }
  }
  return toBase64(encode({ data, width: side, height: side }, 60).data);
}

describe('qrFromJpeg', () => {
  it('reads the text of a QR code in a JPEG frame', () => {
    expect(qrFromJpeg(frameOf('https://cache.example.com'))).toBe('https://cache.example.com');
  });

  it('finds nothing in a frame without a code', () => {
    const blank = encode(
      { data: new Uint8Array(64 * 64 * 4).fill(200), width: 64, height: 64 },
      60,
    );
    expect(qrFromJpeg(toBase64(blank.data))).toBeNull();
  });

  it('finds nothing in bytes that are not a JPEG', () => {
    expect(qrFromJpeg(toBase64(new Uint8Array([1, 2, 3])))).toBeNull();
    expect(qrFromJpeg('')).toBeNull();
  });
});
