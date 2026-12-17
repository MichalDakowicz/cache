import {
  checkImageInput,
  imagePipeline,
  onImagePipeline,
  randomUuid,
  type ImagePipeline,
  type NewImage,
} from '@cache/core';
import { toast } from '../../lib/toast';
import { compress, type Compressed } from './compress';

export type ImageParent = NewImage['parent'];

const REFUSED = {
  'too-big': 'Too big — 25 MB at most',
  unsupported: "Can't use this file — images only",
};

export const NOT_SAVED = "Couldn't save the image";

/** How long a picture waits for the pipeline before the save counts as failed. */
export const START_WAIT_MS = 15_000;

const running = (): Promise<ImagePipeline> =>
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

/** True, with its toast, when the file cannot become an image. */
export function refused(file: File, say: Say = toast): boolean {
  const check = checkImageInput(file.type, file.size);
  if (check === 'ok') return false;
  say(REFUSED[check]);
  return true;
}

/** A file with its display copy made: ready to be stored once it has a parent. */
export interface Prepared {
  file: File;
  display: Compressed;
  /** Its place among the files it came with. */
  at: number;
}

/** Display copies of the files that can be images; the others are toasted and left out. */
export async function prepareImages(files: Iterable<File>, say: Say = toast): Promise<Prepared[]> {
  const ready: Prepared[] = [];
  // the list is read now: a paste's files are gone after the event
  for (const [at, file] of Array.from(files).entries()) {
    if (refused(file, say)) continue;
    try {
      const display = await compress(file);
      if (display) ready.push({ file, display, at });
      else say(REFUSED.unsupported);
    } catch {
      say(NOT_SAVED);
    }
  }
  return ready;
}

export async function storeImages(
  ready: readonly Prepared[],
  parent: ImageParent,
  known?: readonly string[],
  say: Say = toast,
): Promise<string[]> {
  const ids: string[] = [];
  for (const { file, display, at } of ready) {
    const id = known?.[at] ?? randomUuid();
    try {
      const pipeline = await running();
      await pipeline.addImage({
        id,
        parent,
        width: display.width,
        height: display.height,
        originalName: file.name || null,
        display: { bytes: display.bytes, mime: display.mime },
        original: { bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type },
      });
      ids.push(id);
    } catch {
      // this device could not store it (disk full): it is left out, like a refused file
      say(NOT_SAVED);
    }
  }
  return ids;
}

/**
 * Stores pasted, dropped or picked files as images of a note or doc and returns their ids, in
 * order, for the caller to put tokens at the caret. Refused files are toasted and left out.
 * The parent row must exist or be queued before this is called. `known` gives the files their
 * ids when their token lines are already written, in the files' order.
 */
export async function addImages(
  files: Iterable<File>,
  parent: ImageParent,
  known?: readonly string[],
  say: Say = toast,
): Promise<string[]> {
  return storeImages(await prepareImages(files, say), parent, known, say);
}
