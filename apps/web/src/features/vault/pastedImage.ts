const SINGLE_URL = /^(https?:\/\/|data:)\S+$/i;

/**
 * The image a paste carries, or null. Office apps add a picture of the cells next to the text
 * (they always add rtf), and other text next to an image is a text paste too. Only a lone URL
 * as text is the image's own address, which Firefox adds to "Copy Image".
 */
export function pastedImage<T extends { type: string }>(
  types: readonly string[],
  text: string,
  files: readonly T[],
): T | null {
  if (types.includes('text/rtf')) return null;
  if (types.includes('text/plain') && !SINGLE_URL.test(text.trim())) return null;
  return files.find((f) => f.type.startsWith('image/')) ?? null;
}
