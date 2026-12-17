import { DISPLAY_MAX_EDGE, DISPLAY_QUALITY, isAnimated } from '@cache/core';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { deleteCacheFile } from '../../native/cacheDir';
import { readBytes, readHead } from '../../native/readFile';
import type { PickedImage } from './types';

/** The display copy of a picture. */
export interface Compressed {
  bytes: Uint8Array;
  mime: string;
  width: number;
  height: number;
}

/** Decoded no bigger than this: a long edge of 2560 either way, so big photos never sit whole in memory. */
export const LOAD_OPTIONS = { maxWidth: DISPLAY_MAX_EDGE, maxHeight: DISPLAY_MAX_EDGE };
/** Re-encoding drops EXIF and bakes the orientation in. */
export const SAVE_OPTIONS = { format: SaveFormat.WEBP, compress: DISPLAY_QUALITY };

const NEEDS_HEAD = ['image/gif', 'image/webp', 'image/avif'];

/**
 * Null when this phone cannot read the file as a picture. GIFs and animated WebP/AVIF keep their
 * frames: their display copy is the file itself.
 */
export async function compress(src: PickedImage): Promise<Compressed | null> {
  const mime = src.mimeType.toLowerCase();
  try {
    const animated = NEEDS_HEAD.includes(mime) && isAnimated(mime, readHead(src.uri, 64));
    const render = () => ImageManipulator.manipulate(src.uri, LOAD_OPTIONS).renderAsync();
    if (animated) {
      const size =
        src.width && src.height ? { width: src.width, height: src.height } : await render();
      return { bytes: await readBytes(src.uri), mime, width: size.width, height: size.height };
    }
    const out = await (await render()).saveAsync(SAVE_OPTIONS);
    try {
      return {
        bytes: await readBytes(out.uri),
        mime: 'image/webp',
        width: out.width,
        height: out.height,
      };
    } finally {
      deleteCacheFile(out.uri);
    }
  } catch {
    return null;
  }
}
