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

const running = (): Promise<ImagePipeline> =>
  new Promise((resolve) => {
    const ready = imagePipeline();
    if (ready) return resolve(ready);
    const stop = onImagePipeline((p) => {
      stop();
      resolve(p);
    });
  });

/**
 * Stores pasted, dropped or picked files as images of a note or doc and returns their ids, in
 * order, for the caller to put tokens at the caret. Refused files are toasted and left out.
 * The parent row must exist or be queued before this is called.
 */
export async function addImages(files: Iterable<File>, parent: ImageParent): Promise<string[]> {
  const ids: string[] = [];
  // the list is read now: a paste's files are gone after the event
  for (const file of Array.from(files)) {
    const check = checkImageInput(file.type, file.size);
    if (check !== 'ok') {
      toast(REFUSED[check]);
      continue;
    }
    const display = await compress(file);
    if (!display) {
      toast(REFUSED.unsupported);
      continue;
    }
    const id = randomUuid();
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
  }
  return ids;
}
