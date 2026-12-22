import { removeImage, type PendingImage } from '@cache/core';
import { NOT_SAVED, running } from '../images/addImages';
import { dropPreview } from '../images/previews';
import type { createStagedImages } from '../images/stagedImages';
import { toast } from '../../ui/Toast';
import { editBody } from './editBody';
import { addTextLines, textLine } from './noteFrame';
import { failKind, toastSaveFailure } from './saveToast';

export interface Claimed {
  ids: string[];
  files: PendingImage[];
}

/**
 * Hands pictures of the saved note `id` to the pipeline. Each staged file stays until the
 * pipeline has stored it: one that fails is tried again on the next start; one whose files are
 * gone loses its line. `append` puts the lines of the stored ones at the end of the note.
 */
export async function storeStaged(
  files: ReturnType<typeof createStagedImages>,
  id: string,
  { ids, files: records }: Claimed,
  append = false,
): Promise<void> {
  if (!ids.length) return;
  // the note is saved by now: a failure here must not put its text back into the bar
  try {
    const pipeline = await running();
    const { added, gone, failed } = await files.handOver(records, id, (img) =>
      pipeline.addImage(img),
    );
    failed.forEach(() => toast(NOT_SAVED));
    [...added, ...gone].forEach(dropPreview);
    if (append && added.length) await editBody(id, (b) => addTextLines(b, added.map(textLine)));
    // a doc keeps the line of a lost picture
    const inDoc = records[0]?.parent.kind === 'doc';
    if (gone.length && !inDoc) await editBody(id, (body) => gone.reduce(removeImage, body));
  } catch (e) {
    toastSaveFailure(failKind(e));
  }
}
