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

/**
 * Stores pasted, dropped or picked files as images of a note or doc and returns their ids, in
 * order, for the caller to put tokens at the caret. Refused files are toasted and left out.
 * One file at a time is made and stored, so a big batch never sits in memory whole. The parent
 * row must exist or be queued before the first file is stored: pass a function to have it made
 * only once a first display copy exists (it is not called when no file can be made). `known`
 * gives the files their ids when their token lines are already written, in the files' order.
 */
export async function addImages(
  files: Iterable<File>,
  parent: ImageParent | (() => Promise<ImageParent>),
  known?: readonly string[],
  say: Say = toast,
): Promise<string[]> {
  const ids: string[] = [];
  let target: ImageParent | undefined;
  let pipeline: ImagePipeline | undefined;
  // the list is read now: a paste's files are gone after the event
  for (const [at, file] of Array.from(files).entries()) {
    if (refused(file, say)) continue;
    let display: Compressed | null;
    try {
      display = await compress(file);
    } catch {
      say(NOT_SAVED);
      continue;
    }
    if (!display) {
      say(REFUSED.unsupported);
      continue;
    }
    target ??= typeof parent === 'function' ? await parent() : parent;
    const id = known?.[at] ?? randomUuid();
    try {
      // waited for once: when it never starts, the rest would only wait as long again
      pipeline ??= await running();
      await pipeline.addImage({
        id,
        parent: target,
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
      if (!pipeline) break;
    }
  }
  return ids;
}
