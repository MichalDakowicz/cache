const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

/** The name an original is saved under: the one it came with, or one made from its type. */
export const originalFileName = (name: string | null, mime: string): string =>
  name ?? `image.${EXT[mime] ?? 'bin'}`;
