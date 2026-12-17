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
  /** The picture's own type, from its bytes: the original is kept as this, whatever the picker said. */
  originalMime: string;
}

/** Decoded no bigger than this: a long edge of 2560 either way, so big photos never sit whole in memory. */
export const LOAD_OPTIONS = { maxWidth: DISPLAY_MAX_EDGE, maxHeight: DISPLAY_MAX_EDGE };
/** Re-encoding drops EXIF and bakes the orientation in. */
export const SAVE_OPTIONS = { format: SaveFormat.WEBP, compress: DISPLAY_QUALITY };

/** An animated file without its metadata; null for a still one, which is re-encoded. */
async function keptFrames(container: Container, head: Uint8Array, uri: string) {
  if (container === 'webp' && isAnimated('image/webp', head))
    return stripWebp(await readBytes(uri));
  if (container !== 'gif') return null;
  // a GIF says it is animated only by its second frame, so the whole file is read to count them
  const { frames, ...kept } = stripGif(await readBytes(uri));
  return frames > 1 ? kept : null;
}

/**
 * Null when this phone cannot read the file as a picture. The file's own bytes decide what it is,
 * not the picker. Animated GIFs and WebP keep their frames (their EXIF/XMP and comments are cut
 * out) and are not re-encoded; a still one gets the display copy like any picture, and an animated
 * AVIF is flattened, since its metadata is not cut out here.
 */
export async function compress(src: PickedImage): Promise<Compressed | null> {
  try {
    const head = readHead(src.uri, 64);
    const container = sniffContainer(head);
    if (!container) return null;
    const originalMime = `image/${container}`;
    const frames = await keptFrames(container, head, src.uri);
    if (frames) return { ...frames, mime: originalMime, originalMime };
    const render = () => ImageManipulator.manipulate(src.uri, LOAD_OPTIONS).renderAsync();
    const out = await (await render()).saveAsync(SAVE_OPTIONS);
    try {
      return {
        bytes: await readBytes(out.uri),
        mime: 'image/webp',
        width: out.width,
        height: out.height,
        originalMime,
      };
    } finally {
      deleteCacheFile(out.uri);
    }
  } catch {
    return null;
  }
}
