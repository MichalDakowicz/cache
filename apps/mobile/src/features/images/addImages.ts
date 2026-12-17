import {
  checkImageInput,
  imagePipeline,
  onImagePipeline,
  randomUuid,
  type ImagePipeline,
  type NewImage,
} from '@cache/core';
import { markGrow } from '../../lib/growIn';
import { deleteCacheFile } from '../../native/cacheDir';
import { readBytes } from '../../native/readFile';
import { toast } from '../../ui/Toast';
import { sessionGuard } from '../sync/syncInstance';
import { compress, type Compressed } from './compress';
import type { PickedImage } from './types';

export type ImageParent = NewImage['parent'];

export const REFUSED = {
  'too-big': 'Too big — 25 MB at most',
  unsupported: "Can't use this file — images only",
};

export const NOT_SAVED = "Couldn't save the image";

/** How long a picture waits for the pipeline before the save counts as failed. */
export const START_WAIT_MS = 15_000;

export const running = (): Promise<ImagePipeline> =>
  new Promise((resolve, reject) => {
    const ready = imagePipeline();
    if (ready) return resolve(ready);
    const timer = setTimeout(() => {
      stop();
      reject(new Error('no image pipeline'));
    }, START_WAIT_MS);
    const stop = onImagePipeline((p) => {
      clearTimeout(timer);
      stop();
      resolve(p);
    });
  });

type Say = (text: string) => void;

/** True, with its toast, when the file cannot become an image. HEIC goes on: the decoder decides. */
export function refused(src: PickedImage, say: Say = toast): boolean {
  const check = checkImageInput(src.mimeType, src.size, true);
  if (check === 'ok') return false;
  say(REFUSED[check]);
  return true;
}

/** A picture with its display copy made: ready to be stored once it has a parent. */
export interface Prepared {
  src: PickedImage;
  display: Compressed;
  /** Its place among the pictures it came with. */
  at: number;
}

/** Display copies of the pictures that can be images; the others are toasted and left out. */
export async function prepareImages(
  srcs: readonly PickedImage[],
  say: Say = toast,
): Promise<Prepared[]> {
  const ready: Prepared[] = [];
  for (const [at, src] of srcs.entries()) {
    if (refused(src, say)) {
      deleteCacheFile(src.uri);
      continue;
    }
    const display = await compress(src);
    if (display) ready.push({ src, display, at });
    else {
      deleteCacheFile(src.uri);
      say(REFUSED.unsupported);
    }
  }
  return ready;
}

export async function storeImages(
  ready: readonly Prepared[],
  parent: ImageParent,
  known?: readonly string[],
  say: Say = toast,
  live: () => boolean = () => true,
): Promise<string[]> {
  const ids: string[] = [];
  for (const { src, display, at } of ready) {
    const id = known?.[at] ?? randomUuid();
    try {
      // a pick whose sign-in ended is dropped without a word, never added to the next run
      if (!live()) continue;
      const pipeline = await running();
      if (!live()) continue;
      await pipeline.addImage({
        id,
        parent,
        width: display.width,
        height: display.height,
        originalName: src.name,
        display: { bytes: display.bytes, mime: display.mime },
        // its type is what its bytes are, not the picker's word for it
        original: { bytes: await readBytes(src.uri), mime: display.originalMime },
      });
      ids.push(id);
      markGrow(id, display);
    } catch {
      // this phone could not store it (storage full): it is left out, like a refused file
      if (live()) say(NOT_SAVED);
    } finally {
      deleteCacheFile(src.uri);
    }
  }
  return ids;
}

/**
 * Stores picked, taken or pasted pictures as images of a note and returns their ids, in order, for
 * the caller to put tokens in the text. Refused ones are toasted and left out. The parent row must
 * exist or be queued before this is called. `known` gives the pictures their ids when their token
 * lines are already written, in the pictures' order. Each picture is prepared, stored and released
 * before the next.
 */
export async function addImages(
  srcs: readonly PickedImage[],
  parent: ImageParent,
  known?: readonly string[],
  say: Say = toast,
): Promise<string[]> {
  const ids: string[] = [];
  const live = sessionGuard();
  // one at a time: a big gallery pick never holds every display copy in memory at once
  for (const [at, src] of srcs.entries()) {
    const [made] = await prepareImages([src], say);
    if (made) ids.push(...(await storeImages([{ ...made, at }], parent, known, say, live)));
  }
  return ids;
}
