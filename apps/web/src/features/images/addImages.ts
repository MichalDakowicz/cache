import {
  checkImageInput,
  imagePipeline,
  onImagePipeline,
  randomUuid,
  type ImagePipeline,
  type NewImage,
} from '@cache/core';
import { toast } from '../../lib/toast';
import { compress } from './compress';

export type ImageParent = NewImage['parent'];

const REFUSED = {
  'too-big': 'Too big — 25 MB at most',
  unsupported: "Can't use this file — images only",
};

export const NOT_SAVED = "Couldn't save the image";

const running = (): Promise<ImagePipeline> =>
  new Promise((resolve) => {
    const ready = imagePipeline();
    if (ready) return resolve(ready);
    const stop = onImagePipeline((p) => {
      stop();
      resolve(p);
    });
  });

/** True, with its toast, when the file cannot become an image. */
export function refused(file: File): boolean {
  const check = checkImageInput(file.type, file.size);
  if (check === 'ok') return false;
  toast(REFUSED[check]);
  return true;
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
): Promise<string[]> {
  const ids: string[] = [];
  // the list is read now: a paste's files are gone after the event
  for (const [i, file] of Array.from(files).entries()) {
    if (refused(file)) continue;
    const display = await compress(file);
    if (!display) {
      toast(REFUSED.unsupported);
      continue;
    }
    const id = known?.[i] ?? randomUuid();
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
      toast(NOT_SAVED);
    }
  }
  return ids;
}
