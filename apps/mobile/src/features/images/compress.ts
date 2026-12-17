import { DISPLAY_MAX_EDGE, DISPLAY_QUALITY, isAnimated } from '@cache/core';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { sniffContainer, stripGif, stripWebp, type Container } from '../../lib/imageContainer';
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

/** Animated copies are not re-encoded: their metadata chunks are cut out of the file itself. */
const keepFrames = (container: Container, head: Uint8Array): boolean =>
  container === 'gif' || (container === 'webp' && isAnimated('image/webp', head));

/**
 * Null when this phone cannot read the file as a picture. The file's own bytes decide what it is,
 * not the picker. GIFs and animated WebP keep their frames (their EXIF/XMP and comments are cut
 * out); an animated AVIF is flattened, since its metadata is not cut out here.
 */
export async function compress(src: PickedImage): Promise<Compressed | null> {
  try {
    const head = readHead(src.uri, 64);
    const container = sniffContainer(head);
    if (!container) return null;
    if (keepFrames(container, head)) {
      const kept = (container === 'gif' ? stripGif : stripWebp)(await readBytes(src.uri));
      return { ...kept, mime: `image/${container}` };
    }
    const render = () => ImageManipulator.manipulate(src.uri, LOAD_OPTIONS).renderAsync();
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
