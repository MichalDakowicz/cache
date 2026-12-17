import { isAnimated } from './animated';
import { stripGif, stripWebp, type Container, type Stripped } from './container';

/**
 * An animated GIF or WebP without its metadata (EXIF, XMP, comments), frames kept; null for a
 * still one, or any other container, which the caller re-encodes. `head` is the file's first
 * bytes, `all` reads the whole file and is only called when the frames are really kept.
 */
export async function keptFrames(
  container: Container,
  head: Uint8Array,
  all: () => Uint8Array | Promise<Uint8Array>,
): Promise<Stripped | null> {
  if (container === 'webp') return isAnimated('image/webp', head) ? stripWebp(await all()) : null;
  if (container !== 'gif') return null;
  // a GIF says it is animated only by its second frame, so the whole file is read to count them
  const { frames, ...kept } = stripGif(await all());
  return frames > 1 ? kept : null;
}
