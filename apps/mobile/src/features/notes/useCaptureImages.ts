import { useMemo, useRef } from 'react';
import { randomUuid, removeImage, type Spot } from '@cache/core';
import { createStaged } from '../../lib/captureStage';
import { deleteCacheFile } from '../../native/cacheDir';
import type { ImageSource } from '../images/AddImageSheet';
import { addImages, refused } from '../images/addImages';
import { pickFromGallery, takePhoto, takePendingPicks } from '../images/pickImages';
import { whenOpen } from '../images/pickGuard';
import { dropPreview, stagePreview } from '../images/previews';
import type { PickedImage } from '../images/types';
import { editBody } from './editBody';
import { textLine } from './noteFrame';
import { routePicks } from './pickTarget';
import { failKind, toastSaveFailure } from './saveToast';
import type { RowsEditor } from './useRowsEditor';

export interface Claimed {
  ids: string[];
  files: PickedImage[];
}

/**
 * Pictures of the note being written. It is not saved yet, so a picture shows from its own file
 * and waits; it is stored once the note is queued (`store`).
 */
export function useCaptureImages(editor: RowsEditor, openBar: () => void) {
  const staged = useMemo(() => createStaged<PickedImage>(), []);
  const now = useRef({ editor, openBar });
  now.current = { editor, openBar };

  /** The lines go in once Cache is open: a lock that fell during the camera keeps them until the unlock. */
  const stage = (picked: PickedImage[], at: Spot | null) =>
    whenOpen(() => {
      const lines = picked.flatMap((file) => {
        if (!refused(file)) {
          const id = randomUuid();
          staged.add(id, file);
          stagePreview(id, file.uri);
          return [textLine(id)];
        }
        deleteCacheFile(file.uri);
        return [];
      });
      if (!lines.length) return;
      now.current.openBar();
      now.current.editor.insertImages(lines, at);
    });

  /** Creates the images of the saved note; a picture that cannot be stored loses its line. */
  const store = async (noteId: string, { ids, files }: Claimed): Promise<void> => {
    if (!ids.length) return;
    // the note is saved by now: a failure here must not put its text back into the bar
    try {
      const added = await addImages(files, { kind: 'note', id: noteId }, ids);
      const lost = ids.filter((id) => !added.includes(id));
      if (lost.length) await editBody(noteId, (body) => lost.reduce(removeImage, body));
    } catch (e) {
      toastSaveFailure(failKind(e));
    } finally {
      ids.forEach(dropPreview);
    }
  };

  return {
    stage,
    store,
    /** The pictures the saved text holds leave with it; those it no longer holds are gone. */
    claim: (text: string): Claimed => {
      const { ids, files, dropped } = staged.claim(text);
      dropped.forEach((file, id) => {
        dropPreview(id);
        deleteCacheFile(file.uri);
      });
      return { ids, files };
    },
    restore: (c: Claimed) => staged.restore(c.ids, c.files),
    choose: async (source: ImageSource) => {
      const at = now.current.editor.spot();
      stage(await (source === 'camera' ? takePhoto() : pickFromGallery()), at);
    },
    paste: (rowId: number, image: PickedImage) => stage([image], now.current.editor.spot(rowId)),
    /** Pictures that came back to an activity Android killed meanwhile. */
    takePending: () =>
      void takePendingPicks().then((p) => p.length && routePicks(p, (x) => stage(x, null))),
  };
}
