import type { ImagePipeline } from '@cache/core';

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

export const originalFileName = (name: string | null, mime: string): string =>
  name ?? `image.${EXT[mime] ?? 'bin'}`;

/** Downloads the untouched original under the name it came with. */
export async function saveOriginal(pipeline: ImagePipeline, id: string): Promise<void> {
  const [file, name] = await Promise.all([pipeline.fetchOriginal(id), pipeline.originalName(id)]);
  if (!file) return;
  const url = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = originalFileName(name, file.mime);
  link.click();
  // not at once: Firefox and Electron may still be about to read it
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
