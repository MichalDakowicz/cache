/** The largest picture a person can add; the bucket allows the same per object. */
export const MAX_INPUT_BYTES = 25 * 1024 * 1024;
/** The display copy's long edge, in pixels. */
export const DISPLAY_MAX_EDGE = 2560;
/** WebP quality of the display copy (0–1, as canvas.toBlob takes it). */
export const DISPLAY_QUALITY = 0.85;

/** Pictures every device decodes. With HEIC_MIMES, exactly the bucket's allowed_mime_types. */
export const IMAGE_INPUT_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
];
/** Taken only on a device that can decode them (the phone); browsers and Electron cannot. */
export const HEIC_MIMES = ['image/heic', 'image/heif'];

export type ImageInputCheck = 'ok' | 'too-big' | 'unsupported';

/** Whether a picture can be added on this device; `heic`: the device decodes HEIC/HEIF. */
export function checkImageInput(mime: string, bytes: number, heic = false): ImageInputCheck {
  const type = mime.toLowerCase();
  if (!IMAGE_INPUT_MIMES.includes(type) && !(heic && HEIC_MIMES.includes(type))) {
    return 'unsupported';
  }
  return bytes > MAX_INPUT_BYTES ? 'too-big' : 'ok';
}

const EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

export type ImageKind = 'display' | 'original';

/** Where a file of an image lives in the `images` bucket. */
export const imagePath = (owner: string, id: string, kind: ImageKind, mime: string): string =>
  `${owner}/${id}/${kind}.${EXT[mime.toLowerCase()] ?? 'bin'}`;
