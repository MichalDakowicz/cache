const u16be = (b: Uint8Array, i: number) => ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
const u16le = (b: Uint8Array, i: number) => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);
const u24le = (b: Uint8Array, i: number) => u16le(b, i) | ((b[i + 2] ?? 0) << 16);
const u32be = (b: Uint8Array, i: number) => u16be(b, i) * 65536 + u16be(b, i + 2);
const tag = (b: Uint8Array, i: number, text: string) =>
  [...text].every((c, k) => b[i + k] === c.charCodeAt(0));

type Size = { width: number; height: number };

function jpeg(b: Uint8Array): Size | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1] ?? 0;
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      i += 2;
      continue;
    }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: u16be(b, i + 5), width: u16be(b, i + 7) };
    }
    i += 2 + u16be(b, i + 2);
  }
  return null;
}

function webp(b: Uint8Array): Size | null {
  if (tag(b, 12, 'VP8X')) return { width: 1 + u24le(b, 24), height: 1 + u24le(b, 27) };
  if (tag(b, 12, 'VP8L') && b[20] === 0x2f) {
    const bits = (b[21] ?? 0) | ((b[22] ?? 0) << 8) | ((b[23] ?? 0) << 16) | ((b[24] ?? 0) << 24);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
  }
  if (tag(b, 12, 'VP8 ') && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
    return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  }
  return null;
}

/** AVIF/HEIF keep the size in an 'ispe' box near the start: version/flags, width, height. */
function heif(b: Uint8Array): Size | null {
  if (!tag(b, 4, 'ftyp')) return null;
  for (let i = 8; i + 16 <= b.length; i++) {
    if (tag(b, i, 'ispe')) return { width: u32be(b, i + 8), height: u32be(b, i + 12) };
  }
  return null;
}

/** Pixel size read from an image's header (PNG, GIF, JPEG, WebP, AVIF); null when unknown. */
export function imageSize(b: Uint8Array): Size | null {
  if (b[0] === 0x89 && tag(b, 1, 'PNG')) return { width: u32be(b, 16), height: u32be(b, 20) };
  if (tag(b, 0, 'GIF8')) return { width: u16le(b, 6), height: u16le(b, 8) };
  if (b[0] === 0xff && b[1] === 0xd8) return jpeg(b);
  if (tag(b, 0, 'RIFF') && tag(b, 8, 'WEBP')) return webp(b);
  if (tag(b, 4, 'ftyp')) return heif(b);
  return null;
}
